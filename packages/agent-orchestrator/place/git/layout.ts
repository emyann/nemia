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

/** Where the entry `name` at the top of `shared` leads, as the disk has it, where it is a link; undefined where it is none. */
const ledTo = (shared: string, name: string) => {
  const at = path.join(shared, name);
  return fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ? fs.realpathSync(at) : undefined;
};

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

/** The flag that opens a folder to name it alone, which needs no right to read it (Linux's `O_PATH`, which Node does not name). */
const NAMED_ALONE = 0o10000000;

/**
 * The owner's rights put back on the folder `dir`, and on every folder in it where `deep`: a session can take them from what it made.
 * Each is held open as it is changed and gone into, so a link put in its place meanwhile is never followed.
 */
function unlocked(dir: string, deep: boolean) {
  const { O_DIRECTORY, O_NOFOLLOW } = fs.constants;
  const fd = fs.openSync(dir, NAMED_ALONE | O_DIRECTORY | O_NOFOLLOW);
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

/**
 * Where a session finds `file`, by its path from `shared`: inside a folder of git's that is a link, one of `led`, by that folder's name;
 * and a path that climbs out where it is in none.
 */
const within = (shared: string, led: readonly { name: string; to: string }[], file: string) => {
  const real = realIn(file);
  const through = led.find(({ to }) => real !== to && isInside(path.relative(to, real)));
  return through === undefined ? path.relative(fs.realpathSync(shared), real) : path.join(through.name, path.relative(through.to, real));
};

/**
 * What a session in a worktree is given in place of `named`, its folder laid on the way: the laid folder at `shared`, the real one in it to
 * read, empty where the folders laid for every worktree are, each of git's folders at its mode, then what `named` has inside those. A file
 * named at the top of `shared` is a link there, and is named no more; for one deeper, but in the worktree's own folder, the folder at the
 * top that holds it is read. What lies in a folder of git's that is a link is found under that folder's name, from where the link leads,
 * and at its own path too where it is named by one outside `shared`.
 * @param named What `beside` names where nothing is laid, `shared` and `own` among it.
 * @param shared The folder git keeps the repository in.
 * @param own The worktree's own folder inside it.
 * @param ours The folder of the run's branches, or null where the workspace was cut for none.
 */
export function laid(named: readonly Beside[], shared: string, own: string, ours: string | null) {
  const dir = path.join(shared, LAID, path.basename(own));
  const top = topOf(shared);
  lay(dir, standsFor(top));
  const mounts = top.filter((entry) => gitLayout(entry) === 'mounted').map(({ name }) => ({ name, to: ledTo(shared, name) }));
  const led = mounts.flatMap(({ name, to }) => (to === undefined ? [] : [{ name, to }]));
  const mine = `${within(shared, led, own)}${path.sep}`;
  const placed = named.filter((b) => b.path !== shared).map((b) => ({ b, at: within(shared, led, b.path) }));
  const inside = placed.filter(({ at }) => isInside(at));
  const held = inside.filter(
    ({ b, at }) => at.includes(path.sep) && !at.startsWith(mine) && (fs.statSync(b.path, { throwIfNoEntry: false })?.isFile() ?? false),
  );
  const read = new Set(held.map(({ at }) => at.slice(0, at.indexOf(path.sep))));
  const gone = new Set([...held, ...inside.filter(({ at }) => !at.includes(path.sep))].map(({ b }) => b));
  const mounted = mounts.map(({ name, to }) => {
    const at = path.join(shared, name);
    const access = read.has(name) ? 'read' : gitAccess({ folder: 'shared', name }, ours);
    return (to === undefined ? { path: at, access } : { path: at, access, from: to }) satisfies Beside;
  });
  const isLed = (at: string) => led.some(({ name }) => at.startsWith(`${name}${path.sep}`));
  const isElsewhere = (b: Beside) => !isInside(path.relative(shared, b.path));
  return [
    { path: shared, access: 'write', from: dir },
    { path: path.join(shared, REAL), access: 'read', from: shared },
    { path: path.join(shared, REAL, LAID), access: 'read', from: path.join(dir, REAL) },
    ...mounted,
    ...placed.flatMap(({ b, at }) => {
      if (!isLed(at)) return gone.has(b) ? [] : [b];
      const there = { path: path.join(shared, at), access: b.access, from: realIn(b.path) } satisfies Beside;
      return [...(isElsewhere(b) ? [b] : []), ...(gone.has(b) ? [] : [there])];
    }),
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
