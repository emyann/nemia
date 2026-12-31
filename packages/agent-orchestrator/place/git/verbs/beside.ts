/**
 * `beside`: what a workspace's own programs need that lies outside it, or that they may only read inside what they write, asked as a step's
 * session is filed, so a session its machine walls is given it. Takes `{ workspace, run }`; answers `{ beside }`: the folder git keeps the
 * repository in, and for a worktree its own folder inside it, written, since a commit writes there; in them, each entry git obeys, read, as
 * `gitAccess` says; the `.git` file of a worktree, read; and, read, each file git took its configuration from in that workspace, the files
 * those include among them, and the person's ignore file. So nothing the session writes is what a git outside the wall is configured by.
 * Each is absolute, there and named once, by the name git reads it by, a link as the link. An entry git would obey if it appeared is made
 * first, empty, since what is not there cannot be mounted: a `config.worktree` in each folder, the folders of hooks, attributes,
 * submodules and remotes, and the log of the checkout's `HEAD`. Branches are read, and their logs, but those of `run`, the run
 * whose work it is, whose two folders are written. A file an include names is read too where the
 * session could write it, whether git takes it now or not. A folder in no repository answers none. Refuses a `workspace` that is no
 * directory, a file an include names that is not there and that the session could make, a repository that keeps its branches in no files,
 * a link in place of a file or a folder it makes, which it would write through, and a file to read reached through a
 * link the session could replace.
 *
 * A checkout, whose own folder of git's is the shared one, is where packages are installed and a command is asked (`nemia exec`), and no
 * step works there: that folder is read whole, and nothing is made in it. A mount of a folder outlives what git replaces inside it, so
 * its configuration stays read whatever a git outside the wall does there; a command that commits runs in a worktree. Refuses a `.git`
 * there that is a link the command could replace.
 *
 * On Linux a worktree's session is given a folder laid for it in place of the shared one, where git's files are links and no file it reads
 * rests on a mount a git outside the wall takes away (`laid`, `layout.ts`). Its worktree's own folder stays the real one, since the host
 * reads `HEAD` and `index` there; the one file git replaces in it, `config.worktree`, is kept from being replaced by git's own lock on it.
 *
 * No credential is among them: a key and a credential helper's store are read by other programs, and the place names neither.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { GitFolder } from '../../../contracts/git-access.contract.ts';
import { gitAccess, logsOf, namedFor } from '../access.ts';
import { git, gitSays, HELD_REFS, isDirectory, refused, runRefs } from '../git.ts';
import { laid } from '../layout.ts';
import { linkIn, quoted } from '../strays.ts';
import type { PlaceAnswers, PlaceRequests } from '../../../src/place/place.ts';

/** One path beside a workspace, and whether its programs read it or write it. */
type Beside = PlaceAnswers['beside']['beside'][number];

/** Whether `file` is a regular file, a link to one included. */
const isFile = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

/** Whether `dir` holds `p`, or is it, by where the disk has them both. */
const holds = (dir: string, p: string) => {
  const rel = path.relative(fs.realpathSync(dir), fs.realpathSync(p));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};

/** How git names a file as the origin of a value. */
const FILE_ORIGIN = 'file:';

/** The files git took a value from, off `git config --list --show-origin -z`: an origin, then a value, each closed by a NUL. */
const originsIn = (listed: string) =>
  listed
    .split('\0')
    .filter((said, i) => i % 2 === 0 && said.startsWith(FILE_ORIGIN))
    .map((said) => said.slice(FILE_ORIGIN.length));

/** What names a file git includes in its configuration, whether its condition holds or not. */
const INCLUDE = '^include(if\\..*)?\\.path$';

/** The ignore file git reads for the person where they name none (`core.excludesFile`), as git finds it, `~` left for git to spell out. */
const ignoreFile = () => path.join(process.env.XDG_CONFIG_HOME || '~/.config', 'git', 'ignore');

/** The entries made where they are missing: the folders git would obey in the shared one. */
const MADE = ['hooks', 'info', 'modules', 'objects/info', 'remotes', 'branches'];

/**
 * Git's lock on the worktree's own configuration, by its name in the worktree's own folder. Held while the worktree stands, it has git
 * refuse to replace that file, whose mount a session's reading of it rests on; `git worktree remove` passes over it.
 */
const HELD_CONFIG = 'config.worktree.lock';

/**
 * The folder of the logs of every ref, made where a session is given a laid folder and named to write: `logs` above it holds the log of the
 * checkout's `HEAD`, a file git replaces, so the session only reads it whole.
 */
const REF_LOGS = logsOf('refs');

/** What git's configuration names the programs of Git LFS by, which keeps its files in a folder of the shared one, `lfs`. */
const LFS = '^filter\\.lfs\\.';

/**
 * The file at `file`, holding `why`, made where it is missing and never written through: the session writes the folder it is in, and
 * could leave a link there to a branch, or to a file outside the repository, which is taken away.
 */
function held(file: string, why: string) {
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return;
  fs.rmSync(file, { force: true, recursive: true });
  fs.writeFileSync(file, `${why}\n`, { flag: 'wx' });
}

/** The files made in the folder `shared`, and in the worktree's folder `own`. */
const filesOf = (shared: string, own: string) => [
  ...[shared, own].map((dir) => path.join(dir, 'config.worktree')),
  path.join(shared, 'packed-refs'),
  path.join(shared, 'logs', 'HEAD'),
];

/** The folder of the run's branches made in `shared`, `ours`, and that of their logs. */
const runFoldersOf = (shared: string, ours: string) => [ours, logsOf(ours)].map((name) => path.join(shared, name));

/** A new empty file at `file`, where nothing is there yet; what is there is left as it is, and no link is followed. */
function madeFile(file: string) {
  if (fs.lstatSync(file, { throwIfNoEntry: false })) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '', { flag: 'wx' });
}

/**
 * What git would obey if it appeared in the folder `shared`, or in the worktree's folder `own`, made there empty; the file git packs refs
 * into, and the log of the checkout's `HEAD`; and the folders of the branches of a run and of their logs (`runFoldersOf`), each with the
 * file that keeps it there.
 */
function madeIn(shared: string, own: string, ours: string) {
  for (const name of MADE) fs.mkdirSync(path.join(shared, name), { recursive: true });
  for (const file of filesOf(shared, own)) madeFile(file);
  for (const folder of runFoldersOf(shared, ours)) {
    fs.mkdirSync(folder, { recursive: true });
    held(path.join(folder, HELD_REFS), 'keeps this folder there while a session works, and is no branch');
  }
}

/**
 * The folder `dir`, git's shared one or a worktree's own as `folder` says, to write, and what is there of its entries named one by one for
 * a session whose run's branches are in `ours`.
 */
const foldersOf = (folder: GitFolder, dir: string, ours: string) => [
  { path: dir, access: 'write' } satisfies Beside,
  ...namedFor(ours)
    .filter((entry) => entry.folder === folder)
    .map((entry) => ({ path: path.join(dir, entry.name), access: gitAccess(entry, ours) }) satisfies Beside)
    .filter((entry) => fs.existsSync(entry.path)),
];

/** `file`, then each folder above it. */
function upFrom(file: string) {
  const all = [file];
  for (let at = file; path.dirname(at) !== at; at = path.dirname(at)) all.push(path.dirname(at));
  return all;
}

/** Whether `file` is a link. */
const isLink = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

/** The folders a session writes, `dirs`, and one it only reads wherever it lies, `but`. */
type Written = { readonly dirs: readonly string[]; readonly but?: string };

/** Whether a session that writes `written` could make or write the entry at `file`, there or not. */
const writable = ({ dirs, but }: Written, file: string) => {
  const there = upFrom(path.dirname(file)).find((dir) => fs.existsSync(dir)) ?? file;
  return !(but !== undefined && holds(but, there)) && dirs.some((dir) => holds(dir, there));
};

/** Whether `file` is reached through a link that a session that writes `written` could replace, itself or a folder above it. */
const replaceable = (written: Written, file: string) => upFrom(file).some((at) => isLink(at) && writable(written, at));

/** Every file an include names in the configuration files `origins`, or in one so named, from its own folder, there or not. */
function* includedFrom(workspace: string, origins: readonly string[]) {
  const seen = new Set(origins);
  for (const file of seen) {
    if (!isFile(file)) continue;
    const said = yield* gitSays(workspace, ['config', '-f', file, '--no-includes', '--type=path', '-z', '--get-regexp', INCLUDE]);
    for (const pair of (said ?? '').split('\0').filter(Boolean))
      seen.add(path.resolve(path.dirname(file), pair.slice(pair.indexOf('\n') + 1)));
  }
  return [...seen].slice(origins.length);
}

/**
 * `answer`, what a workspace whose own folder of git's is `own` needs, as its session is given it: laid, on Linux, for a worktree.
 * Elsewhere it is given as it is: macOS judges a path by its name, whatever file is there, and a checkout is given the shared folder whole.
 */
function* givenOf(workspace: string, answer: readonly Beside[], shared: string, own: string, ours: string) {
  if (own === shared || process.platform !== 'linux') return answer;
  const lfs = yield* gitSays(workspace, ['config', '--get-regexp', LFS]);
  for (const name of [REF_LOGS, ...(lfs ? ['lfs'] : [])]) fs.mkdirSync(path.join(shared, name), { recursive: true });
  const lock = path.join(own, HELD_CONFIG);
  held(
    lock,
    "Nemia holds git's lock on config.worktree while this worktree stands: a walled session here reads that file and must not write it",
  );
  return laid([{ path: lock, access: 'read' }, { path: path.join(shared, REF_LOGS), access: 'write' }, ...answer], shared, own, ours);
}

/**
 * What a worktree's programs need of git's folders, for a session whose run's branches are in `ours`, and first what it lacks of them made
 * there; or why it is refused, where the run's branches could not be held apart or a link stands in the place of what is made.
 */
function heldIn(shared: string, own: string, ours: string) {
  if (!isDirectory(path.join(shared, 'refs', 'heads')))
    return refused(
      `${path.join(shared, 'refs', 'heads')} is no folder, so ${shared} keeps its branches in no files of their own, and a session could not be held to its run's: convert the repository (git refs migrate --ref-format=files), then ask again`,
    );
  const link = [...runFoldersOf(shared, ours), ...filesOf(shared, own)].map((file) => linkIn(shared, file)).find(Boolean);
  if (link)
    return refused(
      `${link} is a link, so what is made there for a session, and what the session writes, would be made where it leads: read what it leads to, then remove it (rm ${quoted(link)}), then ask again`,
    );
  madeIn(shared, own, ours);
  return { folders: [...foldersOf('shared', shared, ours), ...foldersOf('own', own, ours)] };
}

/** The verb's body. */
export function* beside({ workspace, run }: PlaceRequests['beside']) {
  if (!isDirectory(workspace)) return refused(`${workspace} is not a directory, so nothing is beside it: name a workspace that is there`);
  const said = yield* gitSays(workspace, ['rev-parse', '--path-format=absolute', '--git-common-dir', '--git-dir']);
  const [shared, own] = said?.split('\n').map((dir) => path.resolve(dir)) ?? [];
  if (shared === undefined || own === undefined) return { beside: [] };
  const ours = runRefs(run);
  const isCheckout = own === shared;
  const held = isCheckout ? { folders: [{ path: shared, access: 'read' } satisfies Beside] } : heldIn(shared, own, ours);
  if ('refused' in held) return held;
  const top = yield* gitSays(workspace, ['rev-parse', '--path-format=absolute', '--show-toplevel']);
  const pointer = path.join(top ?? workspace, '.git');
  const kept = [...held.folders, ...(isFile(pointer) ? [{ path: pointer, access: 'read' } satisfies Beside] : [])];
  const origins = originsIn(yield* git(workspace, ['config', '--list', '--show-origin', '-z'])).map((file) =>
    path.resolve(workspace, file),
  );
  const ignore = path.resolve(
    workspace,
    yield* git(workspace, ['config', '--type=path', '--default', ignoreFile(), '--get', 'core.excludesFile']),
  );
  const written: Written = isCheckout ? { dirs: [workspace], but: shared } : { dirs: [workspace, shared] };
  const included = (yield* includedFrom(workspace, [...new Set(origins)])).filter(
    (file) => writable(written, file) || replaceable(written, file),
  );
  const missing = included.find((file) => !isFile(file));
  if (missing)
    return refused(
      `${missing} is not there, a session could make it, and git's configuration includes it: make the file, or take the include out`,
    );
  const known = new Set(kept.map((b) => fs.realpathSync(b.path)));
  const read = [...new Set([...origins, ...included, ...(isFile(ignore) && !writable(written, ignore) ? [ignore] : [])])].filter(
    (file) => isFile(file) && !known.has(fs.realpathSync(file)) && !(isCheckout && holds(shared, file)),
  );
  const answer = [...kept, ...read.map((file) => ({ path: file, access: 'read' }) satisfies Beside)];
  if (isCheckout && isLink(pointer) && writable(written, pointer))
    return refused(
      `${pointer} is a link, which a command here could replace, and git finds the repository there: put the folder it leads to in its place`,
    );
  const linked = answer.find((b) => b.access === 'read' && isFile(b.path) && replaceable(written, b.path));
  if (linked)
    return refused(
      `${linked.path} is reached through a link, which a session could replace, and git reads its configuration there: put the file it leads to in its place`,
    );
  return { beside: yield* givenOf(workspace, answer, shared, own, ours) };
}
