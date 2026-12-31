/**
 * `remove`: take away what a run left in a repository. Takes `{ repo, workspaces, branches }`; removes each worktree of `workspaces` by
 * `git worktree remove`, never forced, so git refuses one that holds a change; then prunes git's list of worktrees whose directory is gone,
 * and takes away the folder laid for each (`layout.ts`); then deletes each branch of `branches`, and a run's folder of branches once none
 * is left in it, and that of their logs. Answers `{ removed, left, deleted, kept }`: what went, and what git would not remove or delete,
 * each with why. Refuses a repository that is no directory.
 *
 * A branch is deleted by `git update-ref`: `git branch -D` rewrites git's configuration and `packed-refs` each time, and on Linux a session
 * at work in the checkout itself, given either to read, could then write the new one. A branch packed before is still taken out of
 * `packed-refs`, which rewrites it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { EVERY_RUN, logsOf } from '../access.ts';
import { failedWords, git, gitSays, HELD_REFS, isDirectory, refused } from '../git.ts';
import { sharedOf } from '../host.ts';
import { laidForgotten } from '../layout.ts';
import { linkIn } from '../strays.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/**
 * Why the branch kept as `ref` is not deleted, or undefined where it may be: a worktree of `held` is on it, a session left a link in place
 * of a folder above it, so it is another branch's file, or it is not there.
 */
function* keptWords(repo: string, ref: string, held: ReadonlyMap<string, string>) {
  const at = held.get(ref);
  if (at !== undefined) return `${ref} is ${at}`;
  const shared = sharedOf(repo);
  const link = shared && linkIn(shared, path.dirname(path.join(shared, ref)));
  if (link) return `${ref} is another branch, reached through a link: remove ${link}, which deletes no branch`;
  const there =
    (yield* gitSays(repo, ['rev-parse', '--verify', '--quiet', ref])) ?? (yield* gitSays(repo, ['symbolic-ref', '--quiet', ref]));
  return there === undefined ? `${repo} has no ${ref}` : undefined;
}

/** What is in the file `file`, by its lines; none where there is no such file. */
const linesOf = (file: string) =>
  fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? fs.readFileSync(file, 'utf8').trimEnd().split('\n') : [];

/**
 * The branches a rebase or a bisect holds, each with which, by its whole name: git lists its worktree as on no branch, and says which only
 * in the files it keeps the work in, in the worktree's own folder.
 */
function midWork(repo: string) {
  const shared = sharedOf(repo);
  if (shared === undefined) return [];
  const linked = path.join(shared, 'worktrees');
  const all = [shared, ...(isDirectory(linked) ? fs.readdirSync(linked).map((name) => path.join(linked, name)) : [])];
  return all.flatMap((own) => [
    ...['rebase-merge/head-name', 'rebase-merge/update-refs', 'rebase-apply/head-name']
      .flatMap((name) => linesOf(path.join(own, name)))
      .filter((line) => line.startsWith('refs/heads/'))
      .map((ref) => [ref, `in the middle of a rebase, kept in ${own}`] as const),
    ...linesOf(path.join(own, 'BISECT_START')).map((name) => [`refs/heads/${name}`, `in the middle of a bisect, kept in ${own}`] as const),
  ]);
}

/**
 * What holds each branch no removal may take, by the branch's whole name: the worktree it is checked out in, off git's own list, or a
 * rebase or a bisect (`midWork`).
 */
function* heldIn(repo: string) {
  const blocks = (yield* git(repo, ['worktree', 'list', '--porcelain'])).split('\n\n').map((block) => block.split('\n'));
  const said = (lines: readonly string[], key: string) => lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1);
  const out = blocks.map((lines) => [said(lines, 'branch') ?? '', `checked out at ${said(lines, 'worktree') ?? ''}`] as const);
  return new Map([...midWork(repo), ...out]);
}

/**
 * The folders of the runs that `branches` are of taken away, and those of their logs, each once the file that keeps it there is all it
 * holds; one reached through a link is another's, and is left.
 */
function emptied(repo: string, branches: readonly string[]) {
  const shared = sharedOf(repo);
  if (shared === undefined) return;
  const [, , every] = EVERY_RUN.split('/');
  for (const run of new Set(
    branches.map((branch) => branch.split('/')).flatMap(([top, id, leaf]) => (top === every && leaf ? [id ?? ''] : [])),
  ))
    for (const dir of [EVERY_RUN, logsOf(EVERY_RUN)].map((every) => path.join(shared, every, run))) {
      if (linkIn(shared, dir) || !isDirectory(dir) || fs.readdirSync(dir).some((name) => name !== HELD_REFS)) continue;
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
  const shared = sharedOf(repo);
  if (shared !== undefined) laidForgotten(shared);
  const deleted: string[] = [];
  const kept: Array<{ branch: string; said: string }> = [];
  const held = branches.length ? yield* heldIn(repo) : new Map<string, string>();
  for (const branch of branches) {
    const ref = `refs/heads/${branch}`;
    const said = yield* keptWords(repo, ref, held);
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
