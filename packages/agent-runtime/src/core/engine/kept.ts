/**
 * What a store keeps of each task, measured: its journal, the bodies it is first to name, and the sessions its journal names,
 * read off the entries as the store holds them, so no body is read. A caller that measures again hands the same `JournalsRead`, and a
 * journal whose stamp (`JournalOps.stamps`) did not move is not read again.
 */
import fs from 'node:fs';
import { Effect } from 'effect';
import type { JournalError, StoreOps } from './journal.ts';
import { refsOf, type BodyRef } from './bodies.ts';

/** One attempt a journal names: its number, and the id its harness knew its session by, when the journal says one. */
type KeptAttempt = { n: number; nativeId?: string };

/**
 * What the store keeps of one task: its journal's bytes on disk, the bytes of the bodies it is first to name, the harness it
 * was filed on, when it names one, and its attempts; `unread`, in words, when its journal did not read.
 */
export type JournalKept = { taskId: string; journal: number; bodies: number; harness?: string; attempts: KeptAttempt[]; unread?: string };

/**
 * The bytes `file` takes on the disk, as the file system counts them (`lstat().blocks * 512`): a folder's with everything
 * under it, a link's own and never its target's. `undefined` for a path that is not there; `seen`, given, takes each path
 * counted, and one already there counts nothing. A folder that does not read, as a session can leave its own, counts what of it did.
 * @param file The path to measure.
 * @param seen The paths counted so far, added to as each is counted, or undefined to count every path.
 */
export const diskBytesOf = (file: string, seen?: Set<string>) => {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (seen?.has(file)) return 0;
  seen?.add(file);
  let bytes = stat.blocks * 512;
  if (!stat.isDirectory()) return bytes;
  try {
    for (const name of fs.readdirSync(file)) bytes += diskBytesOf(`${file}/${name}`, seen) ?? 0;
  } catch {
    return bytes;
  }
  return bytes;
};

/**
 * The harness and the attempts the stored entries `entries` name: an attempt by its `starting`, its id by its `ended` or the task's
 * `settled`.
 */
const sessionsIn = (entries: readonly unknown[]) => {
  const attempts: KeptAttempt[] = [];
  let harness: string | undefined;
  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as Stored;
    if (e.kind === 'filed' && typeof e.harness === 'string') harness = e.harness;
    if (e.kind === 'starting' && typeof e.attempt === 'number' && !attempts.some((a) => a.n === e.attempt)) attempts.push({ n: e.attempt });
    idInto(attempts, e);
  }
  return { ...(harness === undefined ? {} : { harness }), attempts };
};

/** A stored entry, as far as the measure reads it. */
type Stored = { kind?: unknown; attempt?: unknown; nativeId?: unknown; harness?: unknown };

/** The session id `e` says, put on the attempt it ends, or, for a `settled`, on the last attempt where no end gave one. */
const idInto = (attempts: KeptAttempt[], e: Stored) => {
  if (typeof e.nativeId !== 'string' || e.nativeId === '') return;
  if (e.kind === 'ended') {
    const ended = attempts.find((a) => a.n === e.attempt);
    if (ended) ended.nativeId = e.nativeId;
  }
  const last = attempts.at(-1);
  if (e.kind === 'settled' && last && last.nativeId === undefined) last.nativeId = e.nativeId;
};

/** What a journal said when it was read: its stamp then, none in a store that offers none, the bodies it names, and its sessions. */
type JournalRead = { stamp: string | undefined; refs: readonly BodyRef[]; sessions: ReturnType<typeof sessionsIn> };

/** What the journals said when each was last read, by task: what one measure leaves to the next. */
export type JournalsRead = Map<string, JournalRead>;

/** What `taskId`'s journal says: what `known` read at the `stamp` it still stands at, else read now and kept there where it has one. */
const journalSaid = (ops: StoreOps, taskId: string, stamp: string | undefined, known: JournalsRead) => {
  const said = known.get(taskId);
  if (said !== undefined && said.stamp === stamp) return Effect.succeed(said);
  known.delete(taskId);
  const entries: Effect.Effect<readonly unknown[], JournalError> = (ops.readOnce ?? ops.read)(taskId);
  return Effect.map(entries, (read) => {
    const now: JournalRead = { stamp, refs: [...new Set(read.flatMap(refsOf))], sessions: sessionsIn(read) };
    if (stamp !== undefined) known.set(taskId, now);
    return now;
  });
};

/**
 * Every task `ops` lists, in its order, with what the store keeps of it (`JournalKept`). A body is counted once, for the first
 * task whose journal names it, by its file's bytes on disk where the store says where it keeps it, else by the size it lists;
 * a journal by its file's, and 0 from a store that says no place. A journal that does not read is named with its bytes and
 * `unread`, and stops no other. Each is read once and its entries kept nowhere (`readOnce`), and one whose stamp stands where `known`
 * read it is not read: what it said then is what it says. A task no longer listed is dropped from `known`. Yields between tasks.
 * @param ops The store.
 * @param known What the last measure read, by task, which this one reads from and leaves up to date.
 */
export const journalsKept = Effect.fn('journalsKept')(function* (ops: StoreOps, known: JournalsRead = new Map()) {
  const stamps = ops.stamps ? yield* ops.stamps.pipe(Effect.catch(() => Effect.succeed(undefined))) : undefined;
  const listed = ops.bodies ? yield* ops.bodies.list.pipe(Effect.catch(() => Effect.succeed([]))) : [];
  const sizes = new Map(listed.map((body) => [body.ref, body.bytes]));
  const at = ops.bodies?.located;
  const taken = new Set<BodyRef>();
  const bodyBytes = (ref: BodyRef) => {
    if (taken.has(ref)) return 0;
    taken.add(ref);
    return (at ? diskBytesOf(at(ref)) : undefined) ?? sizes.get(ref) ?? 0;
  };
  const kept: JournalKept[] = [];
  const tasks = yield* ops.list;
  const listing = new Set(tasks);
  for (const taskId of known.keys()) if (!listing.has(taskId)) known.delete(taskId);
  for (const taskId of tasks) {
    const file = ops.located?.journal(taskId);
    const journal = (file ? diskBytesOf(file) : undefined) ?? 0;
    const read = yield* Effect.result(journalSaid(ops, taskId, stamps?.get(taskId), known));
    if (read._tag === 'Failure') kept.push({ taskId, journal, bodies: 0, attempts: [], unread: read.failure.message });
    else {
      const bodies = read.success.refs.reduce((sum, ref) => sum + bodyBytes(ref), 0);
      kept.push({ taskId, journal, bodies, ...read.success.sessions });
    }
    yield* Effect.yieldNow;
  }
  return kept;
});
