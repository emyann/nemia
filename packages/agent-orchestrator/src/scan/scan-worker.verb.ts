/**
 * The program of the thread a scan of what Nemia fills outside the store runs in (`ScanFiber`, scan.verb.ts, which runs this file by its
 * path and stops it). It follows the links of the folders it is handed, walks each by `readdir` and `lstat`, says how far it is, and last
 * what it found. It opens no file, writes nothing, and follows no link inside a folder.
 *
 * It reads synchronously, which costs no one but this thread, and makes room for the sessions that share the disk: it reads for
 * `BURST_MS`, then rests `REST` times as long as that took, so a disk made slow by others is asked less; and on Linux, where a thread has a
 * priority of its own, it takes the lowest. It loads Node's built-ins and `scan-folder.ts` alone.
 */
import fs from 'node:fs';
import os from 'node:os';
import { setTimeout as rest } from 'node:timers/promises';
import { parentPort, workerData } from 'node:worker_threads';
import {
  isIn,
  isRepositoryOf,
  scanFate,
  scanReach,
  type FolderAsked,
  type ScanAsked,
  type ScannedFolder,
  type ScanSaid,
} from './scan-folder.ts';

/** How long it reads before it rests, in milliseconds, and how many times as long it then rests. */
const BURST_MS = 8;
const REST = 3;

/** How often it says how far it is, in milliseconds, and how many names it reads between two looks at the clock. */
const SAY_MS = 1000;
const LOOK_EVERY = 32;

/** The size of a block of `stat`, in bytes. */
const BLOCK = 512;

const { folders, store, home, harnesses } = workerData as ScanAsked;

/** What `read` answers, or null where the disk refuses it. */
const orNull = <A>(read: () => A) => {
  try {
    return read();
  } catch {
    return null;
  }
};

/** `folder` with its links followed, or as it was given where that does not read. */
const realOr = (folder: string) => orNull(() => fs.realpathSync(folder)) ?? folder;

const real = { store: realOr(store), home: realOr(home), harnesses: [...new Set(harnesses.map(realOr))] };

/** A folder asked, its links followed, as every name that came to it gave it. */
type Root = FolderAsked & { readonly isTools: boolean; readonly unsized?: 'Missing' | 'Unread' };

/** One folder asked, its links followed, or why they were not. */
const rootOf = (asked: FolderAsked) => {
  const isTools = asked.kind !== 'Volume';
  try {
    return { ...asked, path: fs.realpathSync(asked.path), isTools } satisfies Root as Root;
  } catch (err) {
    const { code } = err as NodeJS.ErrnoException;
    const unsized = code === 'ENOENT' || code === 'ENOTDIR' ? 'Missing' : 'Unread';
    return { ...asked, isTools, unsized } satisfies Root as Root;
  }
};

/** The folders asked, those of one real path as one; a tool's that is not there, and what is in the store, in none. */
const rootsAsked = () => {
  const roots = new Map<string, Root>();
  for (const root of folders.map(rootOf)) {
    if (root.isTools && root.unsized === 'Missing') continue;
    if (scanReach(root.path, real.store, real.home, real.harnesses, null) === 'Store') continue;
    const met = roots.get(root.path);
    roots.set(
      root.path,
      met === undefined
        ? root
        : { ...(met.isTools ? met : root), mounts: [...met.mounts, ...root.mounts], isTools: met.isTools || root.isTools },
    );
  }
  return [...roots.values()];
};

const roots = rootsAsked();
const asked = new Set(roots.map((root) => root.path));
const counts = { names: 0, folders: { read: 0, total: roots.length } };
const say = (said: ScanSaid) => parentPort?.postMessage(said);

/** The files of several names met so far, by their file system. */
const met = new Map<number, Set<number>>();

/** Whether a file of several names was met under another one; from now on it was. */
const isMet = ({ dev, ino }: fs.Stats) => {
  const inodes = met.get(dev) ?? new Set<number>();
  met.set(dev, inodes);
  if (inodes.has(ino)) return true;
  inodes.add(ino);
  return false;
};

let burst = performance.now();
let said = burst;

/**
 * Rests where the burst is over, having said how far the scan is where a second passed. Asked at each folder listed, since an empty one
 * holds no name to ask it at, and at every `LOOK_EVERY`th name.
 */
const paced = async () => {
  const now = performance.now();
  if (now - burst < BURST_MS) return;
  if (now - said >= SAY_MS) {
    say({ counts });
    said = now;
  }
  await rest((now - burst) * REST);
  burst = performance.now();
};

/** The walk of one folder asked: where it began, what it read so far, and the folders met and not listed yet. */
type Walk = {
  readonly mounted: string | null;
  readonly dev: number;
  readonly waiting: string[];
  readonly sum: { bytes: number; names: number; unread: number; elsewhere: number };
  holdsRepository: boolean;
};

/** Counts a folder met inside, to be listed later, where it is one the scan enters from there. */
const folderMet = ({ mounted, dev, waiting, sum }: Walk, at: string, stat: fs.Stats) => {
  if (asked.has(at)) return;
  const reach = scanReach(at, real.store, real.home, real.harnesses, mounted);
  if (reach === 'Store') return;
  if (reach !== 'Walk' || stat.dev !== dev) {
    sum.elsewhere += 1;
    return;
  }
  sum.bytes += stat.blocks * BLOCK;
  waiting.push(at);
};

/** Counts one name: a folder to list later, and anything else, a link among them, by its own size, once. */
const nameMet = (walk: Walk, at: string) => {
  const stat = orNull(() => fs.lstatSync(at));
  walk.sum.names += 1;
  counts.names += 1;
  if (stat === null) walk.sum.unread += 1;
  else if (stat.isDirectory()) folderMet(walk, at, stat);
  else if (stat.nlink < 2 || !isMet(stat)) walk.sum.bytes += stat.blocks * BLOCK;
};

/** Counts each of `names`, those of the folder `at`, resting on the way. */
const namesMet = async (walk: Walk, at: string, names: readonly string[]) => {
  for (const name of names) {
    nameMet(walk, `${at}/${name}`);
    if (counts.names % LOOK_EVERY === 0) await paced();
  }
};

/** What is read of a folder that is walked: its size, what of it did not read or was not entered, and whether a repository is in it. */
const walked = async (root: Root, top: fs.Stats, names: readonly string[]) => {
  const walk: Walk = {
    mounted: root.mounts.length > 0 ? root.path : null,
    dev: top.dev,
    waiting: [],
    sum: { bytes: top.blocks * BLOCK, names: 1, unread: 0, elsewhere: 0 },
    holdsRepository: false,
  };
  counts.names += 1;
  await namesMet(walk, root.path, names);
  for (let at = walk.waiting.pop(); at !== undefined; at = walk.waiting.pop()) {
    const folder = at;
    await paced();
    const inside = orNull(() => fs.readdirSync(folder));
    if (inside === null) walk.sum.unread += 1;
    else {
      walk.holdsRepository ||= isRepositoryOf(inside);
      await namesMet(walk, folder, inside);
    }
  }
  return { ...walk.sum, holdsRepository: walk.holdsRepository };
};

/** What a folder that has no size is said as. */
const unsizedRow = (unsized: NonNullable<ScannedFolder['unsized']>) =>
  ({ bytes: null, unsized, names: 0, unread: 0, elsewhere: 0 }) satisfies Partial<ScannedFolder>;

/** The folders asked that are a repository, or hold one further down. */
const repositories: string[] = [];

/** One folder asked, as the scan found it. */
const folderFound = async (root: Root) => {
  const { kind, path, mounts, isTools } = root;
  const isKept = isTools || real.harnesses.some((harness) => isIn(path, harness));
  const isWritten = mounts.some((mount) => !mount.readOnly);
  const unsizedAs = (unsized: NonNullable<ScannedFolder['unsized']>) => ({
    kind,
    path,
    mounts,
    ...unsizedRow(unsized),
    fate: scanFate({ isKept, isWritten, isRepository: null }),
  });
  if (root.unsized !== undefined) return unsizedAs(root.unsized);
  const reach = scanReach(path, real.store, real.home, real.harnesses, mounts.length > 0 ? path : null);
  if (reach === 'Home' || reach === 'Harness') return unsizedAs(reach);
  const top = orNull(() => fs.lstatSync(path));
  const names = orNull(() => fs.readdirSync(path));
  if (top === null || names === null) return unsizedAs('Unread');
  const { holdsRepository, ...sum } = await walked(root, top, names);
  const isRepository = isRepositoryOf(names);
  if (isRepository || holdsRepository) repositories.push(path);
  return { kind, path, mounts, ...sum, fate: scanFate({ isKept, isWritten, isRepository }) };
};

/**
 * A row, saying it was judged at its root where it is the person's and a repository is further down, one that has a row of its own among
 * them: asked once every folder is read, since that one may be read last.
 */
const judged = (row: ScannedFolder) =>
  (row.fate === 'Yours' && repositories.some((at) => isIn(at, row.path)) ? { ...row, judgedAt: 'Root' } : row) satisfies ScannedFolder;

if (process.platform === 'linux') orNull(() => os.setPriority(os.constants.priority.PRIORITY_LOW));

say({ counts });
const found: ScannedFolder[] = [];
for (const root of roots) {
  found.push(await folderFound(root));
  counts.folders.read += 1;
}
say({ counts, found: found.map(judged) });
