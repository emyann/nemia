/**
 * `fetch`: the remote branch the base branch follows, read again: the upstream of the branch checked out at `repo`. Takes `{ repo }`;
 * answers `Fetched`. It moves git's record of the remote and no checkout, where `follow` moves the checkout too. A branch that follows
 * none, one that follows a branch of this same repository, and a checkout on no branch are `no-upstream`. Refuses a `repo` that is no
 * directory, or no git repository.
 */
import { gitSays, isDirectory, refused, type Reply } from '../git.ts';
import { unfetched, upstreamOf } from '../upstream.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** The verb's body. */
export function* fetch({ repo }: PlaceRequests['fetch'], folder: () => string) {
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so there is no remote of it to read`) satisfies Reply<'fetch'>;
  if ((yield* gitSays(repo, ['rev-parse', '--git-dir'])) === undefined)
    return refused(`${repo} is not a git repository, so there is no remote of it to read`) satisfies Reply<'fetch'>;
  const branch = yield* gitSays(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  const upstream = branch ? yield* upstreamOf(repo, branch) : undefined;
  if (!upstream || upstream.remote === '.') return { state: 'no-upstream' } satisfies Reply<'fetch'>;
  const failed = yield* unfetched(repo, upstream, folder());
  return (failed === undefined ? { state: 'fetched' } : { state: 'unfetched', message: failed }) satisfies Reply<'fetch'>;
}
