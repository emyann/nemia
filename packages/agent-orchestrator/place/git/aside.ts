/**
 * A fetch in two halves, since git signs in and writes a repository in one command. A git that may write a repository a session reaches
 * runs behind the machine's wall (`wall.ts`), where nothing of the home is written and, on Linux, ssh refuses a configuration that includes
 * a file of root's. So the half that speaks to the remote runs bare in a repository aside: one of Nemia's own, in a folder no session
 * reaches, which borrows the objects of the real one and includes the configuration git reads there. The half that writes is the fetch as
 * it is typed, behind the wall, with the repository aside in place of the remote's address.
 */
import fs from 'node:fs';
import path from 'node:path';
import { gitSays, printed } from './git.ts';
import { sharedOf, topOf } from './host.ts';

/** Git asks no one at a terminal for a credential: one the machine does not hold fails the fetch at once. */
const NO_PROMPT = { GIT_TERMINAL_PROMPT: '0' };

/** How a repository aside is named in its folder, before what makes it its own. */
const NAMED = 'aside-';

/** How old a repository aside is before it is one a stopped fetch left, in milliseconds: past the longest a fetch may take. */
const LEFT_MS = 24 * 60 * 60 * 1_000;

/** What git lists its configuration by, each key after the file that sets it. */
const ORIGINS = ['config', '--list', '--show-origin', '--name-only', '-z'];

/** What the file of a key opens with in that list. */
const OF_FILE = 'file:';

/** The files `listed` names, as `ORIGINS` printed it in `cwd`, each once and in the order git read them. */
const filesOf = (listed: string, cwd: string) => [
  ...new Set(
    listed
      .split('\0')
      .filter((entry) => entry.startsWith(OF_FILE))
      .map((entry) => path.resolve(cwd, entry.slice(OF_FILE.length))),
  ),
];

/** `file` as the value of a key in a file of git's configuration. */
const quoted = (file: string) => `"${file.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** The repositories aside that a fetch stopped before its end left in `folder`, taken away. */
function swept(folder: string) {
  for (const name of fs.readdirSync(folder)) {
    const at = path.join(folder, name);
    const made = name.startsWith(NAMED) ? fs.statSync(at, { throwIfNoEntry: false })?.mtimeMs : undefined;
    if (made !== undefined && Date.now() - made > LEFT_MS) fs.rmSync(at, { recursive: true, force: true });
  }
}

/** What a repository aside is set to, whatever the files it includes say: bare, serving every object, and tidying nothing up. */
const ASIDE_CONFIG = `[core]
\tbare = true
[uploadpack]
\tallowFilter = true
\tallowAnySHA1InWant = true
[gc]
\tauto = 0
[maintenance]
\tauto = false
`;

/**
 * The empty folder `at` made a repository aside of the one of `repo`, whose top is `top`. The configuration it includes is each file git
 * reads there and not here, one the person includes by the repository's folder among them, in the order git reads them and but one an
 * earlier of them includes by itself: read twice, a key with several values would have each twice. No value of it is read or written.
 */
function* madeAside(repo: string, top: string, at: string) {
  const shared = sharedOf(repo) ?? top;
  const format = yield* gitSays(repo, ['rev-parse', '--show-object-format']);
  const init = ['init', '--quiet', '--bare', '--template=', ...(format ? [`--object-format=${format}`] : []), at];
  yield* printed({ cmd: 'git', cwd: at, args: init });
  fs.mkdirSync(path.join(at, 'objects', 'info'), { recursive: true });
  fs.writeFileSync(path.join(at, 'objects', 'info', 'alternates'), `${path.join(shared, 'objects')}\n`);
  const shallow = path.join(shared, 'shallow');
  if (fs.existsSync(shallow)) fs.copyFileSync(shallow, path.join(at, 'shallow'));
  const config = path.join(at, 'config');
  const listed = { cmd: 'git', cwd: top, args: ORIGINS, env: { GIT_DIR: at }, aside: true } as const;
  const there = filesOf(yield* printed({ cmd: 'git', cwd: top, args: ORIGINS }), top);
  let here = filesOf(yield* printed(listed), top);
  for (const file of there) {
    if (here.includes(file)) continue;
    fs.appendFileSync(config, `[include]\n\tpath = ${quoted(file)}\n`);
    here = filesOf(yield* printed(listed), top);
  }
  fs.appendFileSync(config, ASIDE_CONFIG);
}

/**
 * `ref` of `remote` fetched into the repository of `repo`, as `git fetch <remote> <ref>` does it; it throws `Failed` with git's words where
 * either half fails.
 * @param repo The repository's folder.
 * @param remote The remote, by its name or its address.
 * @param ref The ref to read there, by its whole name.
 * @param folder The folder of Nemia's own the repository aside is made in.
 */
export function* fetchedAside(repo: string, remote: string, ref: string, folder: string) {
  const top = topOf(repo);
  const address = (yield* gitSays(repo, ['config', '--get-all', `remote.${remote}.url`]))?.split('\n')[0];
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  swept(folder);
  const at = fs.realpathSync(fs.mkdtempSync(path.join(folder, NAMED)));
  try {
    yield* madeAside(repo, top, at);
    const quiet = ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head'];
    yield* printed({
      cmd: 'git',
      cwd: top,
      args: [...quiet, '--refmap=', remote, `+${ref}:${ref}`],
      env: { ...NO_PROMPT, GIT_DIR: at },
      aside: true,
    });
    const stands = ['-c', `url.${at}.insteadOf=${address || remote}`, '-c', 'protocol.file.allow=always'];
    const served = address ? ['-c', `remote.${remote}.uploadpack=git-upload-pack`] : [];
    yield* printed({ cmd: 'git', cwd: repo, args: [...stands, ...served, ...quiet, remote, ref], env: NO_PROMPT });
  } finally {
    fs.rmSync(at, { recursive: true, force: true });
  }
}

/**
 * Whether `ref` of `remote` stands at the commit `at`, as the remote says it now: nothing is to be fetched then. It writes nothing, so it
 * runs bare in the repository; it throws `Failed` where the remote cannot be read.
 * @param repo The repository's folder.
 * @param remote The remote, by its name or its address.
 * @param ref The ref to read there, by its whole name.
 * @param at The commit.
 */
export function* standsAt(repo: string, remote: string, ref: string, at: string) {
  const said = yield* printed({ cmd: 'git', cwd: repo, args: ['ls-remote', '--quiet', remote, ref], env: NO_PROMPT });
  return said.split('\n').includes(`${at}\t${ref}`);
}
