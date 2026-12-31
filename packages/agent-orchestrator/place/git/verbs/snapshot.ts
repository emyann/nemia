/**
 * `snapshot`: the tree of one commit of a remote written into a folder, with no `.git` and no history, with the machine's own
 * credentials, none of them held here. Takes `{ url, ref, into }`, `into` an absolute path not there yet or empty, `ref` a branch,
 * a tag or a full 40-character commit (fetched where the host serves one by its name, as GitHub, GitLab and Bitbucket do), or null
 * for the remote's default branch; answers `{ commit, ref }`: the commit fetched, and the ref it was fetched by (the default
 * branch's name where none was given). Only that commit is fetched (depth 1, no tags). The tree is made in a hidden folder beside
 * `into` and renamed onto it once whole, so `into` is either absent or the whole tree; no session reaches that folder, so git runs bare
 * there; git asks no one at a terminal for a credential. Refuses a relative `into`, an `into` that holds anything, a ref that begins
 * with a dash, and a remote or a ref git cannot reach, in git's last words, no password said.
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { failedWords, git, isDirectory, printed, refused } from '../git.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** Git asks no one at a terminal for a credential: one the machine does not hold fails the fetch at once. */
const NO_PROMPT = { GIT_TERMINAL_PROMPT: '0' };

/** `text` with the password of each URL in it taken out: `scheme://user:secret@host` said as `scheme://user@host`. */
const withoutPassword = (text: string) => text.replace(/([a-z][a-z0-9+.-]*:\/\/[^/@\s:]*):[^/@\s]*@/gi, '$1@');

/** The verb's body. */
export function* snapshot({ url, ref, into }: PlaceRequests['snapshot']) {
  if (!path.isAbsolute(into)) return refused(`${into} is not an absolute path: name the folder to write the tree into from the root`);
  if (fs.existsSync(into) && !(isDirectory(into) && fs.readdirSync(into).length === 0))
    return refused(`${into} holds something, and a tree is written into an empty folder: move it away, or name another folder`);
  if (ref !== null && (ref.length === 0 || ref.startsWith('-')))
    return refused(`${JSON.stringify(ref)} is no branch or tag: name a branch or a tag of the source with --ref`);
  const parent = path.dirname(into);
  fs.mkdirSync(parent, { recursive: true });
  const hidden = path.join(parent, `.${path.basename(into)}.snapshot-${randomUUID().slice(0, 8)}`);
  try {
    let named = ref;
    if (named === null) {
      const heads = yield* printed({ cmd: 'git', args: ['ls-remote', '--symref', '--', url, 'HEAD'], env: NO_PROMPT });
      named = /^ref: refs\/heads\/(\S+)\s+HEAD/m.exec(heads)?.[1] ?? 'HEAD';
    }
    fs.mkdirSync(hidden);
    yield* git(hidden, ['init', '--quiet']);
    const fetch = ['fetch', '--quiet', '--depth', '1', '--no-tags', '--', url, named];
    yield* printed({ cmd: 'git', cwd: hidden, args: fetch, env: NO_PROMPT, aside: true });
    const commit = yield* git(hidden, ['rev-parse', '--verify', 'FETCH_HEAD^{commit}']);
    yield* printed({ cmd: 'git', cwd: hidden, args: ['checkout', '--quiet', '--detach', commit], aside: true });
    fs.rmSync(path.join(hidden, '.git'), { recursive: true, force: true });
    if (fs.existsSync(into)) fs.rmdirSync(into);
    fs.renameSync(hidden, into);
    return { commit, ref: named };
  } catch (err) {
    fs.rmSync(hidden, { recursive: true, force: true });
    return refused(
      withoutPassword(
        `${url}${ref === null ? '' : ` at ${ref}`} could not be fetched: ${failedWords(err)} — check the source and the ref (a branch, a tag, or a full commit the host serves by name), and that the machine Nemia's daemon runs on can read it`,
      ),
    );
  }
}
