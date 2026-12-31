/**
 * What folders hold on disk that is theirs alone (`walk`), and so what removing them frees (`freedBytes`), read with Node and no
 * process: a walk that follows no link and counts a file hardlinked from elsewhere not at all, since its blocks stay while another name
 * holds them. A store: it reads the disk and nothing else.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';

/** The names the walk reads in one go before it lets the process's other work run: a burst of a few milliseconds. */
export const WALK_BURST = 1024;

/** The bytes a block of `lstat` counts, whatever the file system's own block is. */
const BLOCK = 512n;

/** An inode met with more names than one: how many the file system says it has, how many the walk met, and what it holds. */
type Linked = { readonly links: bigint; met: bigint; readonly bytes: number };

/**
 * How a walk tells each name's kind: the kind of each folder asked (`kinds`, in their order), and the kind of a name inside a folder
 * of a kind (`kindIn`), from the folder's kind and the name alone.
 */
export type Sort = { readonly kinds: readonly string[]; readonly kindIn: (kind: string, name: string) => string };

/** The kind every name is of a walk told no `Sort`. */
export const WHOLE = 'whole';

/**
 * What a walk answers of the folders asked, each list in their order: the `bytes` each holds alone, and the same by kind (`kinds`,
 * which add up to them); the names under each that did not read (`unread`: an `lstat` that failed, a folder that did not list), which
 * count no byte and are never taken for empty; whether each folder itself read (`read`); what the files of each kind come to by their
 * sizes, and the names of it that did not read (`files`); and what the walk cost, the `names` it read or tried to and the `bursts` it
 * yielded after.
 */
type Walk = {
  readonly bytes: number[];
  readonly kinds: Record<string, number>[];
  readonly files: Record<string, KindFiles>[];
  readonly unread: number[];
  readonly read: boolean[];
  names: number;
  bursts: number;
};

/** The regular files of one kind, each name of a file counted: the sum of their sizes, how many, and the names that did not read. */
type KindFiles = { size: number; files: number; unread: number };

/** What the walk has counted so far of one folder asked: its share of a `Walk`'s lists. */
type Tally = {
  bytes: number;
  readonly kinds: Record<string, number>;
  readonly files: Record<string, KindFiles>;
  unread: number;
  read: boolean;
};

/**
 * What a walk tells of each name it read, as it reads it: its path, its kind, what it is, its link not followed, and its size and the time
 * it was last written, in whole milliseconds. A name that did not read is not told.
 */
export type Tell = (at: string, kind: string, is: 'folder' | 'file' | 'other', size: number, writtenMs: number) => void;

/** What the walk has counted so far (`Walk`'s cost), every inode with names still to meet, and whom it tells of each name. */
type Walked = { names: number; bursts: number; readonly linked: Map<string, Linked>; readonly tell: Tell | undefined };

/** A folder still to read, of the folder asked whose count is `tally`, and its kind. */
type Inside = { readonly dir: string; readonly tally: Tally; readonly kind: string };

/** `bytes` into the folder asked whose count is `tally`, and into its `kind` there. */
const into = (tally: Tally, kind: string, bytes: number) => {
  tally.bytes += bytes;
  tally.kinds[kind] = (tally.kinds[kind] ?? 0) + bytes;
};

/** The files of `kind` of the folder asked whose count is `tally`, none yet where it was not met. */
const filesIn = (tally: Tally, kind: string) => (tally.files[kind] ??= { size: 0, files: 0, unread: 0 });

/** A name of `kind` that did not read, of the folder asked whose count is `tally`. */
const notRead = (tally: Tally, kind: string) => {
  tally.unread += 1;
  filesIn(tally, kind).unread += 1;
};

/**
 * Count one name, `at`, of kind `kind`, into the folder whose count is `tally`: a folder or a file of one name at once; a file of
 * several names once every one of them was met inside the folders walked, to the folder and the kind where the last was. Answers
 * whether it is a folder, to be read in its turn, and undefined for a name that is not there, which counts nothing.
 */
function counted(at: string, tally: Tally, kind: string, walked: Walked) {
  const stat = fs.lstatSync(at, { bigint: true, throwIfNoEntry: false });
  if (!stat) return undefined;
  const bytes = Number(stat.blocks * BLOCK);
  const files = filesIn(tally, kind);
  walked.tell?.(
    at,
    kind,
    stat.isDirectory() ? 'folder' : stat.isFile() ? 'file' : 'other',
    Number(stat.size),
    Math.max(0, Number(stat.mtimeMs)),
  );
  if (stat.isFile()) {
    files.size += Number(stat.size);
    files.files += 1;
  }
  if (stat.isDirectory() || stat.nlink <= 1n) {
    into(tally, kind, bytes);
    return stat.isDirectory();
  }
  const key = `${stat.dev}:${stat.ino}`;
  const linked = walked.linked.get(key) ?? { links: stat.nlink, met: 0n, bytes };
  linked.met += 1n;
  walked.linked.set(key, linked);
  if (linked.met === linked.links) into(tally, kind, bytes);
  return false;
}

/** The names in the folder `dir` of a kind; none for one that does not list, counted unread. */
function namesIn({ dir, tally, kind }: Inside) {
  try {
    return fs.readdirSync(dir);
  } catch {
    notRead(tally, kind);
    return [];
  }
}

/** `counted`, one more name of the walk: a name that is not there, or whose `lstat` throws, is undefined and counted unread. */
function countedOrNot(at: string, tally: Tally, kind: string, walked: Walked) {
  walked.names += 1;
  let folder: boolean | undefined;
  try {
    folder = counted(at, tally, kind, walked);
  } catch {
    folder = undefined;
  }
  if (folder === undefined) notRead(tally, kind);
  return folder;
}

/** Whether the walk just read the last name of a burst (`WALK_BURST`), the burst then counted: a plain test, no step of its own. */
const burstEnded = (walked: Walked) => {
  if (walked.names % WALK_BURST !== 0) return false;
  walked.bursts += 1;
  return true;
};

/**
 * What each of `dirs` holds on disk that no name outside `dirs` holds too, by its place in `dirs` (`Walk`): the blocks of every folder
 * and of every file all of whose names are inside `dirs`, a link counted as a link and never followed. A file with a name outside
 * `dirs` counts nothing, since the other name still holds it; one whose
 * names are in two of `dirs` counts once, for the folder its last name was met in. The bytes are a floor: a name that does not read
 * counts none and is said in `unread`, and a folder asked that is gone is `read: false`.
 *
 * The walk reads `WALK_BURST` names at a time, the folders asked among them, and yields between two bursts, so a caller in a daemon
 * holds up nothing for longer: `bursts` is `names` over `WALK_BURST`, rounded down.
 *
 * Each name is of a kind (`sort`): a folder asked of its own, a name inside a folder of the kind `kindIn` tells; with no `sort` every
 * name is `WHOLE`. A name that does not read is in no kind.
 *
 * @param dirs The folders walked together, each an absolute path.
 * @param sort How each name's kind is told.
 * @param tell Whom the walk tells of each name it read, nobody where not given.
 * @returns What they hold, by kind too, what did not read and what the walk cost.
 */
export const walk = Effect.fn('walk')(function* (dirs: readonly string[], sort?: Sort, tell?: Tell) {
  const tallies: Tally[] = [];
  const walked: Walked = { names: 0, bursts: 0, linked: new Map(), tell };
  const kindIn = sort?.kindIn ?? ((kind: string) => kind);
  const inside: Inside[] = [];
  for (const [index, dir] of dirs.entries()) {
    const tally: Tally = { bytes: 0, kinds: {}, files: {}, unread: 0, read: false };
    tallies.push(tally);
    const kind = sort?.kinds[index] ?? WHOLE;
    const folder = countedOrNot(dir, tally, kind, walked);
    tally.read = folder !== undefined;
    if (folder) inside.push({ dir, tally, kind });
    if (burstEnded(walked)) yield* Effect.yieldNow;
  }
  for (let next = inside.pop(); next; next = inside.pop()) {
    const { dir, tally } = next;
    for (const name of namesIn(next)) {
      const at = path.join(dir, name);
      const kind = kindIn(next.kind, name);
      if (countedOrNot(at, tally, kind, walked)) inside.push({ dir: at, tally, kind });
      if (burstEnded(walked)) yield* Effect.yieldNow;
    }
  }
  const { names, bursts } = walked;
  return {
    bytes: tallies.map((tally) => tally.bytes),
    kinds: tallies.map((tally) => tally.kinds),
    files: tallies.map((tally) => tally.files),
    unread: tallies.map((tally) => tally.unread),
    read: tallies.map((tally) => tally.read),
    names,
    bursts,
  } satisfies Walk;
});

/**
 * The bytes removing each of `dirs` frees, by its place in `dirs`, when all of them go together: `walk`'s bytes. A floor: a path that
 * does not read counts zero, and so does a folder that is gone.
 *
 * @param dirs The folders that would be removed together, each an absolute path.
 * @returns The bytes each frees, in the order asked.
 */
export const freedBytes = Effect.fn('freedBytes')(function* (dirs: readonly string[]) {
  return (yield* walk(dirs)).bytes;
});
