/**
 * `remove`: take away what a run left in a repository. Takes `{ repo, workspaces, branches }`; removes each worktree of `workspaces` by
 * `git worktree remove`, never forced, so git refuses one that holds a change; then prunes git's list of worktrees whose directory is gone;
 * then deletes each branch of `branches`, and a run's folder of branches once none is left in it. Answers
 * `{ removed, left, deleted, kept }`: what went, and what git would not remove or delete, each with why. Refuses a repository that is no
 * directory.
 *
 * A branch is deleted by `git update-ref`: `git branch -D` rewrites git's configuration and `packed-refs` each time, and on Linux a session
 * at work given either to read could then write the new one. A branch packed before is still taken out of `packed-refs`, which rewrites it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { EVERY_RUN } from '../access.ts';
import { failedWords, git, gitSays, HELD_REFS, isDirectory, refused } from '../git.ts';
import { sharedOf } from '../host.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** Why the branch kept as `ref` is not deleted, or undefined where it may be: it is not there, or a worktree of `checkedOut` is on it. */
function* keptWords(repo: string, ref: string, checkedOut: ReadonlyMap<string, string>) {
  const at = checkedOut.get(ref);
  if (at !== undefined) return `it is checked out at ${at}`;
  const there =
    (yield* gitSays(repo, ['rev-parse', '--verify', '--quiet', ref])) ?? (yield* gitSays(repo, ['symbolic-ref', '--quiet', ref]));
  return there === undefined ? `${repo} has no branch of that name` : undefined;
}

/** The worktree each branch is checked out in, by the branch's whole name, off git's own list. */
function* checkedOutIn(repo: string) {
  const blocks = (yield* git(repo, ['worktree', 'list', '--porcelain'])).split('\n\n').map((block) => block.split('\n'));
  const said = (lines: readonly string[], key: string) => lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1);
  return new Map(blocks.flatMap((lines) => [[said(lines, 'branch') ?? '', said(lines, 'worktree') ?? ''] as const]));
}

/** The folders of the runs that `branches` are of taken away, each once the file that keeps it there is all it holds. */
function emptied(repo: string, branches: readonly string[]) {
  const shared = sharedOf(repo);
  if (shared === undefined) return;
  const [, , every] = EVERY_RUN.split('/');
  for (const run of new Set(
    branches.map((branch) => branch.split('/')).flatMap(([top, id, leaf]) => (top === every && leaf ? [id ?? ''] : [])),
  )) {
    const dir = path.join(shared, EVERY_RUN, run);
    if (!isDirectory(dir) || fs.readdirSync(dir).some((name) => name !== HELD_REFS)) continue;
    fs.rmSync(path.join(dir, HELD_REFS), { force: true });
    fs.rmdirSync(dir);
  }
}

/** The verb's body. */
export function* remove({ repo, workspaces, branches }: PlaceRequests['remove']) {
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so there is no repository to remove anything from`);
  const removed: string[] = [];
  const left: Array<{ path: string; said: string }> = [];
  for (const workspace of workspaces) {
    try {
      yield* git(repo, ['worktree', 'remove', workspace]);
      removed.push(workspace);
    } catch (err) {
      left.push({ path: workspace, said: failedWords(err) });
    }
  }
  yield* gitSays(repo, ['worktree', 'prune']);
  const deleted: string[] = [];
  const kept: Array<{ branch: string; said: string }> = [];
  const checkedOut = branches.length ? yield* checkedOutIn(repo) : new Map<string, string>();
  for (const branch of branches) {
    const ref = `refs/heads/${branch}`;
    const said = yield* keptWords(repo, ref, checkedOut);
    if (said !== undefined) {
      kept.push({ branch, said });
      continue;
    }
    try {
      yield* git(repo, ['update-ref', '--no-deref', '-d', ref]);
      deleted.push(branch);
    } catch (err) {
      kept.push({ branch, said: failedWords(err) });
    }
  }
  emptied(repo, deleted);
  return { removed, left, deleted, kept };
}
