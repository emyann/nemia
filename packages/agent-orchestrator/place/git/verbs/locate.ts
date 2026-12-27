/**
 * `locate`: the commit a name stands for now, read in git's refs alone, which touches no checkout. Takes `{ repo, ref }`; answers
 * `Located`. No name, and every name git reads as the branch checked out at `repo`, is the base branch: its upstream's commit, as last
 * fetched, where the checkout is only behind it, else the checkout's own HEAD, which is the base on a detached HEAD too. Any other name
 * is resolved as git does, then as a branch of each remote. A name is never read as an option of git's (`--end-of-options`).
 */
import { gitSays, isDirectory, refused, type Reply } from '../git.ts';
import { asked, commitOf, refusing } from '../objects.ts';
import { upstreamOf } from '../upstream.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** The whole name git finds `ref` by, null where it is no ref's: a commit's id, or a path from one. */
function* wholeName(repo: string, ref: string) {
  return (yield* asked(repo, ['rev-parse', '--symbolic-full-name', '--verify', '--quiet', '--end-of-options', ref])) || null;
}

/** The base branch `branch`, checked out at `repo` at `head`: its upstream's commit where `head` is only behind it. */
function* based(repo: string, branch: string, head: string | undefined) {
  const upstream = yield* upstreamOf(repo, branch);
  const tip = upstream && (yield* commitOf(repo, upstream.name));
  const behind = head !== undefined && tip !== undefined && (yield* asked(repo, ['merge-base', '--is-ancestor', head, tip])) !== undefined;
  return {
    commit: (behind ? tip : head) ?? null,
    ref: `refs/heads/${branch}`,
    base: true,
    remote: upstream !== undefined && upstream.remote !== '.',
  } satisfies Reply<'locate'>;
}

/** What `ref` names, as git resolves it, then as a branch of each remote. */
function* named(repo: string, ref: string) {
  const remotes = ((yield* asked(repo, ['remote'])) ?? '').split('\n').filter(Boolean);
  for (const name of [ref, ...remotes.map((remote) => `refs/remotes/${remote}/${ref}`)]) {
    const commit = yield* commitOf(repo, name);
    if (commit !== undefined) return { commit, ref: yield* wholeName(repo, name), base: false, remote: false } satisfies Reply<'locate'>;
  }
  return { commit: null, ref: null, base: false, remote: false } satisfies Reply<'locate'>;
}

/** The verb's body. */
export function* locate({ repo, ref }: PlaceRequests['locate']) {
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so it has no branch to read`) satisfies Reply<'locate'>;
  if ((yield* gitSays(repo, ['rev-parse', '--git-dir'])) === undefined)
    return refused(`${repo} is not a git repository, so it has no branch to read`) satisfies Reply<'locate'>;
  return yield* refusing(
    (function* () {
      const branch = yield* asked(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
      const isBase = ref === null || ref === branch || (branch && (yield* wholeName(repo, ref)) === `refs/heads/${branch}`);
      if (!isBase) return yield* named(repo, ref);
      const head = yield* commitOf(repo, 'HEAD');
      return branch ? yield* based(repo, branch, head) : { commit: head ?? null, ref: null, base: true, remote: false };
    })(),
  );
}
