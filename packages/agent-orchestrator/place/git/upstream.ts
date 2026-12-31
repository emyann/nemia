/**
 * The branch of a remote that a branch follows (git's upstream), and its fetch: what `follow` brings a checkout up to, `fetch` reads
 * alone and `locate` answers the base branch from. The remote is read with the machine's own credentials, and only the one branch of it;
 * a fetch moves git's record of the remote and no checkout. None is made while a ref outside the branches leads by name to one
 * (`strayUnder`), which the fetch would move, nor where the remote's branch stands where it was last read; else it is made in two halves
 * (`aside.ts`).
 */
import { fetchedAside, standsAt } from './aside.ts';
import { linkedNow, sharedOf } from './host.ts';
import { failedWords, gitSays } from './git.ts';
import { lookedNow } from './links.ts';
import { strayUnder } from './strays.ts';

/** A branch's upstream: the remote it is read from (`.` for a branch of this repository), the ref fetched there, and git's name for it. */
type Upstream = { readonly remote: string; readonly ref: string; readonly name: string };

/**
 * The upstream of `branch` in `repo`, undefined where it follows none.
 * @param repo The repository's folder, whose checkout is on `branch`.
 * @param branch The branch checked out there, by its short name.
 */
export function* upstreamOf(repo: string, branch: string) {
  const remote = yield* gitSays(repo, ['config', '--get', `branch.${branch}.remote`]);
  const ref = yield* gitSays(repo, ['config', '--get', `branch.${branch}.merge`]);
  const name = yield* gitSays(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']);
  if (!remote || !ref) return undefined;
  return { remote, ref, name: name || `${remote}/${ref.replace(/^refs\/heads\//, '')}` };
}

/**
 * What fetching `upstream`'s branch into `repo` failed with, in git's words and what to do, or naming the link a session put in its way
 * while git ran; undefined once it is fetched.
 * @param repo The repository's folder, whose checkout is on the branch that follows `upstream`.
 * @param upstream The branch of the remote to read.
 * @param folder The folder of Nemia's own the fetch makes a repository in.
 */
export function* unfetched(repo: string, upstream: Upstream, folder: string) {
  if (upstream.remote === '.') return undefined;
  const shared = sharedOf(repo);
  const strayed = shared && strayUnder(shared, 'refs', null, 'refs/heads');
  if (strayed) return `${upstream.remote} was not read, so ${repo} was not brought up to ${upstream.name}: ${strayed}`;
  try {
    const last = yield* gitSays(repo, ['rev-parse', '--verify', '--quiet', '@{upstream}']);
    if (last && (yield* standsAt(repo, upstream.remote, upstream.ref, last))) return undefined;
    yield* fetchedAside(repo, upstream.remote, upstream.ref, folder);
    return undefined;
  } catch (err) {
    const linked = lookedNow(linkedNow(repo, ['fetch']));
    if (linked) return `${repo} was not brought up to ${upstream.name}: ${linked}`;
    return `${upstream.remote} could not be read, so ${repo} was not brought up to ${upstream.name}: ${failedWords(err)} — check that git can fetch it there (git -C ${repo} fetch ${upstream.remote})`;
  }
}
