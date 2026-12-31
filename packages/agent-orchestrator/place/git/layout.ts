/**
 * The folder a walled session in a worktree finds at `.git` on Linux, in place of the real one: `gitLayout` says how each entry there is
 * given (`contracts/git-layout.contract.ts`), `laid` makes the folder on disk and answers what `beside` names, and `laidForgotten` takes
 * away the folders of worktrees that are gone.
 *
 * Linux drops a read-only mount of a file once a program outside the wall replaces the file, as git does on every change of its
 * configuration, and the session could then write the new one. So no file is mounted in the real folder: the session's `.git` is a folder
 * of its own, `nemia/<worktree>` in the real one, where git's folders are mounted, the real folder is mounted whole and read-only, and
 * git's files are links into that. What the session makes beside them is its own, seen by no other and taken away when the folder is laid
 * again.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { GitLayoutOf, GitTop } from '../../contracts/git-layout.contract.ts';
import type { PlaceAnswers } from '../../src/place/place.ts';
import { gitAccess } from './access.ts';
import { isDirectory } from './git.ts';

/** One path beside a workspace, and whether its programs read it or write it. */
type Beside = PlaceAnswers['beside']['beside'][number];

/** The folder of git's shared one that holds what is laid for each worktree, by the name git gives the worktree. */
const LAID = 'nemia';

/** The name, in a laid folder, of git's real shared folder. */
const REAL = 'nemia-host';

/** The entries no laid folder has: the place's own, and those that send git elsewhere or say another git is at work. */
const LEFT: readonly string[] = [LAID, REAL, 'commondir', 'gitdir', 'gc.pid'];

/**
 * How a session is given one entry at the top of git's shared folder.
 * @param entry The entry: its name, and whether it is a folder or a file.
 */
export const gitLayout: GitLayoutOf = (entry) => {
  if (LEFT.includes(entry.name)) return 'left';
  if (entry.kind === 'folder' || entry.name === 'HEAD') return 'mounted';
  return entry.name === 'packed-refs' ? 'lockable' : 'linked';
};

/**
 * The links `packed-refs` leads through, each to the next, and the last to the real file. Git makes a file's lock beside what its links
 * lead to, and follows five of them at most (MAXDEPTH in its lockfile.c, measured on 2.43.0): with more, the lock of `packed-refs` is
 * made at `p5.lock`, in the laid folder, where git may take it. A cherry-pick and a rebase end by taking it, and write nothing.
 */
const CHAIN = ['packed-refs', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'] as const;

/**
 * Folders where git would write the packed branches anew, beside the lock, so it refuses to: written, they would be the session's alone,
 * and git would then delete the branches it packed. The two beside `p5.new` are for a git that counts a link more or a link less.
 */
const UNWRITTEN = ['p4.new', 'p5.new', 'p6.new'] as const;

/**
 * What the checkout itself is in the middle of, which is no worktree's: a mount of such a folder would refuse the start of a session filed
 * before the work ended and started after.
 */
const CHECKOUTS_WORK: readonly string[] = ['rebase-merge', 'rebase-apply', 'sequencer', 'NOTES_MERGE_WORKTREE'];

/** What stands at a name of a laid folder: a folder or a file to mount on, or a link. */
type Stand = { readonly kind: 'folder' } | { readonly kind: 'file' } | { readonly kind: 'link'; readonly to: string };

/** Whether `at` is a folder or a file, a link by what it leads to; undefined where it is neither. */
const kindOf = (at: string) => {
  const found = fs.statSync(at, { throwIfNoEntry: false });
  if (found?.isDirectory()) return 'folder';
  return found?.isFile() ? 'file' : undefined;
};

/** The entries at the top of `shared`, but the checkout's work and what is neither folder nor file. */
const topOf = (shared: string) =>
  fs
    .readdirSync(shared)
    .sort()
    .flatMap((name) => {
      const kind = CHECKOUTS_WORK.includes(name) ? undefined : kindOf(path.join(shared, name));
      return kind === undefined ? [] : [{ name, kind } satisfies GitTop];
    });

/**
 * What a laid folder holds, by name, for the entries `top` of the real one. `shallow` is a link whether it is there or not: made by the
 * session alone, it would have its git fetch part of a history into a repository that does not know the rest is missing.
 */
const standsFor = (top: readonly GitTop[]) => {
  const stands = new Map<string, Stand>([
    [REAL, { kind: 'folder' }],
    ['shallow', { kind: 'link', to: path.join(REAL, 'shallow') }],
  ]);
  for (const entry of top) {
    const given = gitLayout(entry);
    if (given === 'mounted') stands.set(entry.name, { kind: entry.kind });
    if (given === 'linked') stands.set(entry.name, { kind: 'link', to: path.join(REAL, entry.name) });
  }
  for (const [i, name] of CHAIN.entries()) stands.set(name, { kind: 'link', to: CHAIN[i + 1] ?? path.join(REAL, 'packed-refs') });
  for (const name of UNWRITTEN) stands.set(name, { kind: 'folder' });
  return stands;
};

/** The flag that opens a folder to name it alone, which needs no right to read it (Linux's own, which Node does not name). */
const O_PATH = 0o10000000;

/**
 * The owner's rights put back on the folder `dir`, and on every folder in it where `deep`: a session can take them from what it made.
 * Each is held open as it is changed and gone into, so a link put in its place meanwhile is never followed.
 */
function unlocked(dir: string, deep: boolean) {
  const { O_DIRECTORY, O_NOFOLLOW } = fs.constants;
  const fd = fs.openSync(dir, O_PATH | O_DIRECTORY | O_NOFOLLOW);
  try {
    const held = `/proc/self/fd/${fd}`;
    const { mode } = fs.statSync(held);
    if ((mode & 0o700) !== 0o700) fs.chmodSync(held, (mode & 0o777) | 0o700);
    if (!deep) return;
    for (const entry of fs.readdirSync(held, { withFileTypes: true })) if (entry.isDirectory()) unlocked(path.join(held, entry.name), deep);
  } finally {
    fs.closeSync(fd);
  }
}

/** What is at `at` taken away as it is, a link never followed, with the folders in it a session locked. */
function takenAway(at: string) {
  if (fs.lstatSync(at, { throwIfNoEntry: false })?.isDirectory()) unlocked(at, true);
  fs.rmSync(at, { recursive: true, force: true });
}

/** Whether `stand` is what the disk has at `at` already, no link followed. */
const standsAt = (at: string, stand: Stand | undefined) => {
  const found = fs.lstatSync(at, { throwIfNoEntry: false });
  if (stand?.kind === 'folder') return found?.isDirectory() ?? false;
  if (stand?.kind === 'file') return found?.isFile() ?? false;
  return stand !== undefined && (found?.isSymbolicLink() ?? false) && fs.readlinkSync(at) === stand.to;
};

/** `stand` made at `at`, in place of whatever else is there, which is taken away as it is and never followed. */
function made(at: string, stand: Stand) {
  if (standsAt(at, stand)) return;
  takenAway(at);
  if (stand.kind === 'folder') fs.mkdirSync(at);
  else if (stand.kind === 'file') fs.writeFileSync(at, '', { flag: 'wx' });
  else fs.symlinkSync(stand.to, at);
}

/**
 * The folder `dir` made to hold `stands` and nothing else. A session wrote there before, and one may be at work: what stands already is
 * left alone, since a folder taken away takes the mounts on it from every session that has them.
 */
function lay(dir: string, stands: ReadonlyMap<string, Stand>) {
  for (const folder of [path.dirname(dir), dir]) made(folder, { kind: 'folder' });
  unlocked(dir, false);
  for (const name of fs.readdirSync(dir)) if (!stands.has(name)) takenAway(path.join(dir, name));
  for (const [name, stand] of stands) made(path.join(dir, name), stand);
}

/** The folder `file` is in as the disk has it, and its own name there. */
const realIn = (file: string) => path.join(fs.realpathSync(path.dirname(file)), path.basename(file));

/** Whether `at`, a path from one folder to another, stays inside the first. */
const isInside = (at: string) => at !== '..' && !at.startsWith(`..${path.sep}`) && !path.isAbsolute(at);

/** Whether `p` is the folder `dir` or lies in it, both as the disk has them. */
const isIn = (dir: string, p: string) => isInside(path.relative(dir, p));

/** One of git's folders at the top of the shared one: its name, and where the disk has it, elsewhere than there where it is a link. */
type Top = { readonly name: string; readonly to: string };

/**
 * Where a session finds what the disk has at `real`, by its path from the shared folder, itself at `root`: its own path there; for what
 * lies outside, by the name of a link of `tops` that leads to the folder it is in; and a path that climbs out where none does.
 */
const within = (root: string, tops: readonly Top[], real: string) => {
  const through = isIn(root, real) ? undefined : tops.find(({ to }) => real !== to && isIn(to, real));
  return through === undefined ? path.relative(root, real) : path.join(through.name, path.relative(through.to, real));
};

/**
 * What of `tops` a session only reads because it shows, by whatever name, something of `reads`, each as the disk has it: a link and what
 * it leads to are one folder at two paths, and a mount holds only its own. `whole` names the folders read whole: one in a folder of
 * `reads`, one that holds a file of it, whose own mount would be lost with the file, and one that holds the shared folder, `root`.
 * `inside` is each folder of `reads` in one of the others.
 */
const readIn = (root: string, tops: readonly Top[], reads: readonly string[]) => {
  const files = reads.filter((read) => !isDirectory(read));
  const folders = reads.filter((read) => isDirectory(read));
  const isWhole = ({ to }: Top) => isIn(to, root) || folders.some((read) => isIn(read, to)) || files.some((read) => isIn(to, read));
  const inside = tops
    .filter((top) => !isWhole(top))
    .flatMap(({ name, to }) =>
      folders.filter((read) => isIn(to, read)).map((read) => ({ at: path.join(name, path.relative(to, read)), read })),
    );
  return { whole: new Set(tops.filter(isWhole).map(({ name }) => name)), inside };
};

/**
 * What a session in a worktree is given in place of `named`, its folder laid on the way: the laid folder at `shared`, the real one in it to
 * read, empty where the folders laid for every worktree are, each of git's folders at its mode, then what `named` has inside those. A file
 * named at the top of `shared` is a link there, and is named no more; for one deeper, but in the worktree's own folder, the folder at the
 * top that holds it is read. What lies in a folder of git's that is a link is found under that folder's name, from where the link leads,
 * and at its own path too where it is named by one outside `shared`. What is read is read at every path that shows it (`readIn`).
 * @param named What `beside` names where nothing is laid, `shared` and `own` among it.
 * @param shared The folder git keeps the repository in.
 * @param own The worktree's own folder inside it.
 * @param ours The folder of the run's branches, or null where the workspace was cut for none.
 */
export function laid(named: readonly Beside[], shared: string, own: string, ours: string | null) {
  const dir = path.join(shared, LAID, path.basename(own));
  const top = topOf(shared);
  lay(dir, standsFor(top));
  const root = fs.realpathSync(shared);
  const tops = top
    .filter((entry) => gitLayout(entry) === 'mounted')
    .map(({ name }) => ({ name, to: fs.realpathSync(path.join(shared, name)) }) satisfies Top);
  const given = named.filter((b) => b.path !== shared);
  const reads = [path.join(root, LAID), ...given.filter((b) => b.access === 'read').map((b) => fs.realpathSync(b.path))];
  const { whole, inside } = readIn(root, tops, reads);
  const mountOf = (at: string, access: Beside['access'], from: string) =>
    (from === path.join(root, at)
      ? { path: path.join(shared, at), access }
      : { path: path.join(shared, at), access, from }) satisfies Beside;
  const mine = `${within(root, tops, realIn(own))}${path.sep}`;
  const placed = given.flatMap((b) => {
    const real = realIn(b.path);
    const at = within(root, tops, real);
    if (!isInside(at)) return [b];
    const kept = isIn(root, real) || isIn(shared, b.path) ? [] : [b];
    const isGone = !at.includes(path.sep) || (!at.startsWith(mine) && !isDirectory(b.path));
    return isGone ? kept : [...kept, mountOf(at, b.access, real)];
  });
  const mounted = tops.map(({ name, to }) => mountOf(name, whole.has(name) ? 'read' : gitAccess({ folder: 'shared', name }, ours), to));
  const paths = new Set(placed.map((b) => b.path));
  return [
    { path: shared, access: 'write', from: dir },
    { path: path.join(shared, REAL), access: 'read', from: shared },
    { path: path.join(shared, REAL, LAID), access: 'read', from: path.join(dir, REAL) },
    ...mounted,
    ...inside.map(({ at, read }) => mountOf(at, 'read', read)).filter((b) => !paths.has(b.path)),
    ...placed,
  ] satisfies Beside[];
}

/**
 * The folders laid for worktrees git no longer has taken away. One that will not go is passed over, and tried again the next time: it holds
 * nothing of the repository's, and stops no removal.
 * @param shared The folder git keeps the repository in.
 */
export function laidForgotten(shared: string) {
  const all = path.join(shared, LAID);
  if (!fs.lstatSync(all, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const id of fs.readdirSync(all))
    if (!isDirectory(path.join(shared, 'worktrees', id))) {
      try {
        takenAway(path.join(all, id));
      } catch {
        continue;
      }
    }
  if (fs.readdirSync(all).length === 0) fs.rmdirSync(all);
}
