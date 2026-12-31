/**
 * The branch of a remote that a branch follows (git's upstream), and its fetch: what `follow` brings a checkout up to, `fetch` reads
 * alone and `locate` answers the base branch from. The remote is read with the machine's own credentials, and only the one branch of it;
 * a fetch moves git's record of the remote and no checkout. None is made while a ref outside the branches leads by name to one
 * (`strayUnder`), which the fetch would move.
 */
import { sharedOf } from './host.ts';
import { failedWords, gitSays, printed } from './git.ts';
import { strayUnder } from './strays.ts';

/** Git asks no one at a terminal for a credential: one the machine does not hold fails the fetch at once. */
const NO_PROMPT = { GIT_TERMINAL_PROMPT: '0' };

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
 * What fetching `upstream`'s branch into `repo` failed with, in git's words and what to do; undefined once it is fetched.
 * @param repo The repository's folder.
 * @param upstream The branch of the remote to read.
 */
export function* unfetched(repo: string, upstream: Upstream) {
  if (upstream.remote === '.') return undefined;
  const shared = sharedOf(repo);
  const strayed = shared && strayUnder(shared, 'refs', null, 'refs/heads');
  if (strayed) return `${upstream.remote} was not read, so ${repo} was not brought up to ${upstream.name}: ${strayed}`;
  try {
    yield* printed({
      cmd: 'git',
      cwd: repo,
      args: ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', upstream.remote, upstream.ref],
      env: NO_PROMPT,
    });
    return undefined;
  } catch (err) {
    return `${upstream.remote} could not be read, so ${repo} was not brought up to ${upstream.name}: ${failedWords(err)} — check that git can fetch it there (git -C ${repo} fetch ${upstream.remote})`;
  }
}
