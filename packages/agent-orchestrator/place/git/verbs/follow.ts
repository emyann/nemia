/**
 * `follow`: a checkout brought up to the branch its own branch follows on its remote (git's upstream, `@{upstream}`), whoever moved it
 * there. Takes `{ repo }`; answers `Followed`. Which branch is the truth is the repository's: git's upstream of the branch checked out,
 * set by `git branch --set-upstream-to`, and a branch that follows none, or a repository with no remote, changes nothing. The remote is
 * read with the machine's own credentials, none held here, and git asks no one at a terminal for one (`GIT_TERMINAL_PROMPT=0`); only the
 * upstream's branch is fetched. The checkout is moved only when it is clean and only behind, by a fast-forward, never a merge or a
 * reset: one with commits of its own, a merge in progress, changes not committed or no branch is left as it is, and said, with what to
 * do. Refuses a `repo` that is no directory, or no git repository.
 */
import { ENTERS_NONE, failedWords, git, gitSays, isDirectory, refused, type Reply } from '../git.ts';
import { unfetched, upstreamOf } from '../upstream.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** Why `repo`, on `branch` and behind its upstream, is not to be fast-forwarded, with what to do; undefined when it is. */
function* heldBack(repo: string, branch: string, upstream: string, own: number) {
  if (own > 0)
    return `and holds ${own} commit(s) of its own, so it is not fast-forwarded: push them, or move them to a branch of their own and put ${branch} back on ${upstream}`;
  if ((yield* gitSays(repo, ['rev-parse', '--quiet', '--verify', 'MERGE_HEAD'])) !== undefined)
    return `with a merge in progress, so it is left as it is: commit the merge or abort it (git -C ${repo} merge --abort)`;
  if (yield* git(repo, ['status', '--porcelain', '--untracked-files=no', ENTERS_NONE]))
    return `with changes not committed, so it is left as it is: commit or stash them there, then ${branch} follows before the next step`;
  return undefined;
}

/** The verb's body. */
export function* follow({ repo }: PlaceRequests['follow'], folder: () => string) {
  if (!isDirectory(repo))
    return refused(`${repo} is not a directory, so there is no checkout to follow its remote`) satisfies Reply<'follow'>;
  if ((yield* gitSays(repo, ['rev-parse', '--git-dir'])) === undefined)
    return refused(
      `${repo} is not a git repository, so there is no checkout to follow its remote: name the factory's repository`,
    ) satisfies Reply<'follow'>;
  const branch = yield* gitSays(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (!branch) {
    if (!(yield* gitSays(repo, ['remote']))) return { state: 'no-upstream' } satisfies Reply<'follow'>;
    return {
      state: 'left',
      message: `${repo} is on no branch, so it follows no remote: check out its base branch there (git -C ${repo} switch <branch>)`,
    } satisfies Reply<'follow'>;
  }
  const upstream = yield* upstreamOf(repo, branch);
  if (!upstream) return { state: 'no-upstream' } satisfies Reply<'follow'>;
  const { name } = upstream;
  const failed = yield* unfetched(repo, upstream, folder());
  if (failed) return { state: 'unfetched', upstream: name, message: failed } satisfies Reply<'follow'>;
  const [own = 0, behind = 0] = (yield* git(repo, ['rev-list', '--left-right', '--count', `HEAD...${name}`])).split(/\s+/).map(Number);
  if (behind === 0) return { state: own === 0 ? 'up-to-date' : 'ahead', upstream: name } satisfies Reply<'follow'>;
  const left = (why: string) => ({
    state: 'left' as const,
    upstream: name,
    message: `${repo} is ${behind} commit(s) behind ${name} ${why}`,
  });
  const held = yield* heldBack(repo, branch, name, own);
  if (held) return left(held) satisfies Reply<'follow'>;
  const from = yield* git(repo, ['rev-parse', 'HEAD']);
  try {
    yield* git(repo, ['merge', '--ff-only', '--quiet', name]);
  } catch (err) {
    return left(
      `and git would not fast-forward it: ${failedWords(err)} — move what it names away, then ${branch} follows before the next step`,
    ) satisfies Reply<'follow'>;
  }
  return { state: 'fast-forwarded', upstream: name, from, to: yield* git(repo, ['rev-parse', 'HEAD']) } satisfies Reply<'follow'>;
}
