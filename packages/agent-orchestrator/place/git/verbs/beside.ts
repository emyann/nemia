/**
 * `beside`: what a workspace's own programs need that lies outside it, or that they may only read inside what they write, asked as a step's
 * session is filed, so a session its machine walls is given it. Takes `{ workspace }`; answers `{ beside }`: the folder git keeps the
 * repository in, and for a worktree its own folder inside it, written, since a commit writes there; in them, each entry git obeys, read, as
 * `gitAccess` says; the `.git` file of a worktree, read; and, read, each file git took its configuration from in that workspace, the files
 * those include among them, and the person's ignore file. So nothing the session writes is what a git outside the wall is configured by.
 * Each is absolute, there and named once, by the name git reads it by, a link as the link. An entry git would obey if it appeared is made
 * first, empty, since what is not there cannot be mounted: a `config.worktree` in each folder, and the folders of hooks, attributes and
 * submodules. A folder in no repository answers none. Refuses a `workspace` that is no directory, and a file to read that is a link in a
 * folder the session writes, where the link itself could be replaced.
 *
 * No credential is among them: a key and a credential helper's store are read by other programs, and the place names neither.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { GitFolder } from '../../../contracts/git-access.contract.ts';
import { gitAccess, NAMED } from '../access.ts';
import { git, gitSays, isDirectory, refused } from '../git.ts';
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

/** The ignore file git reads for the person where they name none (`core.excludesFile`), as git finds it, `~` left for git to spell out. */
const ignoreFile = () => path.join(process.env.XDG_CONFIG_HOME || '~/.config', 'git', 'ignore');

/** The entries made where they are missing: the folders git would obey in the shared one. */
const MADE = ['hooks', 'info', 'modules', 'objects/info'];

/** What git would obey if it appeared in the folder `shared`, or in the worktree's folder `own`, made there empty. */
function madeIn(shared: string, own: string) {
  for (const name of MADE) fs.mkdirSync(path.join(shared, name), { recursive: true });
  for (const dir of [shared, own]) fs.writeFileSync(path.join(dir, 'config.worktree'), '', { flag: 'a' });
}

/** The folder `dir`, git's shared one or a worktree's own as `folder` says, to write, and what is there of its entries named one by one. */
const foldersOf = (folder: GitFolder, dir: string) => [
  { path: dir, access: 'write' } satisfies Beside,
  ...NAMED.filter((entry) => entry.folder === folder)
    .map((entry) => ({ path: path.join(dir, entry.name), access: gitAccess(entry) }) satisfies Beside)
    .filter((entry) => fs.existsSync(entry.path)),
];

/** The verb's body. */
export function* beside({ workspace }: PlaceRequests['beside']) {
  if (!isDirectory(workspace)) return refused(`${workspace} is not a directory, so nothing is beside it: name a workspace that is there`);
  const said = yield* gitSays(workspace, ['rev-parse', '--path-format=absolute', '--git-common-dir', '--git-dir']);
  const [shared, own] = said?.split('\n').map((dir) => path.resolve(dir)) ?? [];
  if (shared === undefined || own === undefined) return { beside: [] };
  madeIn(shared, own);
  const top = yield* gitSays(workspace, ['rev-parse', '--path-format=absolute', '--show-toplevel']);
  const pointer = path.join(top ?? workspace, '.git');
  const kept = [
    ...foldersOf('shared', shared),
    ...(own === shared ? [] : foldersOf('own', own)),
    ...(isFile(pointer) ? [{ path: pointer, access: 'read' } satisfies Beside] : []),
  ];
  const origins = originsIn(yield* git(workspace, ['config', '--list', '--show-origin', '-z'])).map((file) =>
    path.resolve(workspace, file),
  );
  const ignore = path.resolve(
    workspace,
    yield* git(workspace, ['config', '--type=path', '--default', ignoreFile(), '--get', 'core.excludesFile']),
  );
  const writes = (file: string) => [workspace, shared].some((dir) => holds(dir, path.dirname(file)));
  const known = new Set(kept.map((b) => fs.realpathSync(b.path)));
  const read = [...new Set([...origins, ...(isFile(ignore) && !writes(ignore) ? [ignore] : [])])].filter(
    (file) => isFile(file) && !known.has(fs.realpathSync(file)),
  );
  const answer = [...kept, ...read.map((file) => ({ path: file, access: 'read' }) satisfies Beside)];
  const linked = answer.find((b) => b.access === 'read' && isFile(b.path) && fs.lstatSync(b.path).isSymbolicLink() && writes(b.path));
  if (linked)
    return refused(
      `${linked.path} is a link, which a session could replace, and git reads its configuration there: put the file it leads to in its place`,
    );
  return { beside: answer };
}
