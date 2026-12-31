/**
 * What a store keeps of each task, measured: its journal, the bodies it is first to name, and the sessions its journal names,
 * read off the entries as the store holds them, so no body is read. A caller that measures again hands the same `JournalsRead`, and a
 * journal whose stamp (`JournalOps.stamps`) did not move is not read again. A store that puts a journal away keeps what it says beside
 * it (`JournalSummary`, `JournalOps.summaries`), so that a new process's first measure does not read it either.
 */
import fs from 'node:fs';
import { Effect, Option, Schema } from 'effect';
import type { JournalError, StoreOps } from './journal.ts';
import { refsOf, type BodyRef } from './bodies.ts';
import { EVENT_KINDS } from '../event-schema.ts';

/**
 * What a journal says to the measure: the bodies it names and what it says of its task's sessions. That is the harness it was filed on
 * and the harness folder it was handed, where it names them; its attempts, each with the id its harness knew its session by, when the
 * journal says one; `continued`, the sessions it was told to continue; `letGo`, that it let its sessions' records go; `openSince`, when
 * the attempt in flight started, whose session's id no entry says yet; and `doubt`, that an entry is of no kind this runtime writes, so a
 * session it may name is not known. `continued` is always written: a summary a store kept from before it was does not decode, and its
 * journal is read, since a session it continues would go unsaid.
 */
const JournalSummary = Schema.Struct({
  refs: Schema.Array(Schema.String),
  harness: Schema.optionalKey(Schema.String),
  harnessFolder: Schema.optionalKey(Schema.String),
  attempts: Schema.Array(Schema.Struct({ n: Schema.Number, nativeId: Schema.optionalKey(Schema.String) })),
  continued: Schema.Array(Schema.String),
  letGo: Schema.optionalKey(Schema.Literal(true)),
  openSince: Schema.optionalKey(Schema.String),
  doubt: Schema.optionalKey(Schema.Literal(true)),
});
export type JournalSummary = typeof JournalSummary.Type;

const summaryKept = Schema.decodeUnknownOption(Schema.fromJsonString(JournalSummary));

/** One attempt a journal names, while its entries are read. */
type KeptAttempt = { n: number; nativeId?: string };

/** What a journal says of its task's sessions, while its entries are read (`JournalSummary`). */
type JournalSessions = {
  harness?: string;
  harnessFolder?: string;
  attempts: KeptAttempt[];
  letGo?: true;
  openSince?: string;
  doubt?: true;
};

/** The sessions of a summary as the measure gives them, `continued` only where the task continued one. */
const sessionsSaid = ({ continued, ...sessions }: Omit<JournalSummary, 'refs'>) => ({
  ...sessions,
  ...(continued.length ? { continued } : {}),
});

/**
 * What the store keeps of one task: its journal's bytes on disk, the bytes of the bodies it is first to name, and what its journal says
 * of its sessions; `unread`, in words, when its journal did not read.
 */
export type JournalKept = { taskId: string; journal: number; bodies: number; unread?: string } & Omit<
  JournalSummary,
  'refs' | 'continued'
> &
  Partial<Pick<JournalSummary, 'continued'>>;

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
 * What the stored entries `entries` say of the task's sessions: an attempt by its `starting`, its id by its `ended` or the task's
 * `settled`, a session continued by the filing's `resumeFrom` or an attempt's.
 */
const sessionsIn = (entries: readonly unknown[]) => {
  const said: JournalSessions = { attempts: [] };
  const continued = new Set<string>();
  for (const entry of entries) {
    const e = (typeof entry === 'object' && entry !== null ? entry : {}) as Stored;
    markedInto(said, e);
    for (const id of continuedBy(e)) continued.add(id);
    idInto(said.attempts, e);
  }
  return { ...said, continued: [...continued] };
};

/** A stored entry, as far as the measure reads it. */
type Stored = {
  kind?: unknown;
  at?: unknown;
  attempt?: unknown;
  nativeId?: unknown;
  harness?: unknown;
  config?: unknown;
  resumeFrom?: unknown;
};

/** What the entry `e` changes of what is `said`: by its kind, one no runtime writes leaving a doubt. */
const markedInto = (said: JournalSessions, e: Stored) => {
  if (e.kind === 'filed') filedInto(said, e);
  else if (e.kind === 'starting') startedInto(said, e);
  else if (e.kind === 'ended' || e.kind === 'settled') delete said.openSince;
  else if (e.kind === 'records-let-go') said.letGo = true;
  else if (typeof e.kind !== 'string' || !EVENT_KINDS.includes(e.kind)) said.doubt = true;
};

/** The session the filing or the start `e` continues, where it names one. */
const continuedBy = (e: Stored) =>
  (e.kind === 'filed' || e.kind === 'starting') && typeof e.resumeFrom === 'string' && e.resumeFrom ? [e.resumeFrom] : [];

/** The harness and the harness folder the filing `e` names, put on `said`. */
const filedInto = (said: JournalSessions, e: Stored) => {
  if (typeof e.harness === 'string') said.harness = e.harness;
  const folder = typeof e.config === 'object' && e.config !== null && 'harnessFolder' in e.config ? e.config.harnessFolder : undefined;
  if (typeof folder === 'string') said.harnessFolder = folder;
};

/** The attempt the start `e` opens, put on `said` once, and since when it is open. */
const startedInto = (said: JournalSessions, e: Stored) => {
  if (typeof e.attempt === 'number' && !said.attempts.some((a) => a.n === e.attempt)) said.attempts.push({ n: e.attempt });
  if (typeof e.at === 'string') said.openSince = e.at;
};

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

/**
 * What a journal's stored entries say to the measure, as plain JSON: what a store that puts the journal away keeps beside it.
 * @param entries The journal's entries as the store holds them, in order.
 */
export const journalSummaryOf = (entries: readonly unknown[]) =>
  ({ refs: [...new Set(entries.flatMap(refsOf))], ...sessionsIn(entries) }) satisfies JournalSummary;

/** What a journal said when it was read: its stamp then, none in a store that offers none, and its summary. */
type JournalRead = { stamp: string | undefined; summary: JournalSummary };

/** What the journals said when each was last read, by task: what one measure leaves to the next. */
export type JournalsRead = Map<string, JournalRead>;

/** The summaries a store kept of the journals it put away, by task. */
type JournalsGiven = NonNullable<StoreOps['summaries']> extends Effect.Effect<infer A, JournalError> ? A : never;

/**
 * What `taskId`'s journal says: what `known` read, or the store kept (`given`), at the `stamp` it still stands at, else read now; kept in
 * `known` where it has a stamp.
 */
const journalSaid = (ops: StoreOps, taskId: string, stamp: string | undefined, known: JournalsRead, given: JournalsGiven | undefined) => {
  const said = known.get(taskId);
  if (said !== undefined && said.stamp === stamp) return Effect.succeed(said);
  known.delete(taskId);
  const away = given?.get(taskId);
  const summary = away !== undefined && away.stamp === stamp ? Option.getOrUndefined(summaryKept(away.summary)) : undefined;
  if (summary !== undefined) {
    const read: JournalRead = { stamp, summary };
    known.set(taskId, read);
    return Effect.succeed(read);
  }
  const entries: Effect.Effect<readonly unknown[], JournalError> = (ops.readOnce ?? ops.read)(taskId);
  return Effect.map(entries, (read) => {
    const now: JournalRead = { stamp, summary: journalSummaryOf(read) };
    if (stamp !== undefined) known.set(taskId, now);
    return now;
  });
};

/**
 * Every task `ops` lists, in its order, with what the store keeps of it (`JournalKept`). A body is counted once, for the first
 * task whose journal names it, by its file's bytes on disk where the store says where it keeps it, else by the size it lists;
 * a journal by its file's, and 0 from a store that says no place. A journal that does not read is named with its bytes and
 * `unread`, and stops no other. Each is read once and its entries kept nowhere (`readOnce`), and one whose stamp stands where `known`
 * read it is not read: what it said then is what it says. With nothing known yet, one the store put away is taken at the summary it kept
 * (`JournalOps.summaries`), and read only where that is of another stamp or does not decode. A task no longer listed is dropped from
 * `known`. Yields between tasks.
 * @param ops The store.
 * @param known What the last measure read, by task, which this one reads from and leaves up to date.
 */
export const journalsKept = Effect.fn('journalsKept')(function* (ops: StoreOps, known: JournalsRead = new Map()) {
  const stamps = ops.stamps ? yield* ops.stamps.pipe(Effect.catch(() => Effect.succeed(undefined))) : undefined;
  const given = known.size === 0 && ops.summaries ? yield* ops.summaries.pipe(Effect.catch(() => Effect.succeed(undefined))) : undefined;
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
    const read = yield* Effect.result(journalSaid(ops, taskId, stamps?.get(taskId), known, given));
    if (read._tag === 'Failure') kept.push({ taskId, journal, bodies: 0, attempts: [], unread: read.failure.message });
    else {
      const { refs, ...sessions } = read.success.summary;
      kept.push({
        taskId,
        journal,
        bodies: refs.reduce((sum, ref) => sum + bodyBytes(ref), 0),
        ...sessionsSaid(sessions),
      });
    }
    yield* Effect.yieldNow;
  }
  return kept;
});
