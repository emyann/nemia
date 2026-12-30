/**
 * The journal: append-only JSONL, one file per task.
 *
 * Append-only is not a storage choice, it is the model — the journal IS the desired state and the
 * history at once, so there is no row to update and therefore no write to get wrong. A task is a
 * file you can `cat`, `tail -f` and diff, which is worth more in a prototype than a query planner.
 *
 * It is a service (not an import) so tests run against memory and spend no filesystem.
 */
import { Context, Effect, Layer, Option, Result, Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import type { Event } from '../domain.ts';
import {
  entryWords,
  FORMER_REASONS,
  HarnessArgsSchema,
  StoredEventSchema,
  StoredFeedEntrySchema,
  type FormerReason,
  type StoredEvent,
} from '../event-schema.ts';
import { FORMER_ARGS, HARNESS_ARGS, TAKEN_ARGS } from '../../harness/args.ts';
import { countRead, countWrite } from './tally.ts';
import {
  FEED_FILE_BYTES,
  FEED_LOCK_WAIT_MS,
  HEADER_BYTES,
  feedLinesOf,
  readFeed,
  rotateFeed,
  withFeedLock,
  type ForgottenFeed,
} from './feed.ts';
import { BodyRefused, filesBodies, memoryBodies, resolver, split, type BodyOps, type BodyRef, type Resolved } from './bodies.ts';
import { removeBody, sweep } from './sweep.ts';
import { filesMarks, markOf, type SettledMark } from './settled-mark.ts';
import { TaskId, taskIdRefusal } from '../model.ts';
import { APPEND_REFUSALS, appendRefusal, type AppendRefusalReason } from './append-refusal.ts';

/**
 * One entry of the store-wide feed: an event, and which task it happened to.
 *
 * This is the engine's API to whatever is built on top of it. A workflow layer that wants
 * "when task A settles, file task B" reads this and never touches a task journal — which is the
 * boundary that keeps sequencing out of the engine.
 */
export type FeedEntry = { taskId: string; event: Event };

/** A feed entry as the Task door gives it: its task by its `TaskId`, branded nominally where the door decodes the feed. */
type TaskFeedEntry = { taskId: TaskId; event: Event };

/**
 * Where a reader got to. Opaque and monotonic. A store that bounds its feed drops the oldest lines, and a cursor before the oldest
 * line it keeps has expired: a read from it answers `expired` (the cursor the kept lines begin after), and its reader starts over.
 *
 * The file-backed journal makes it a byte offset, so resuming is a seek and never a scan. A
 * SQL-backed one would make it a row id. A consumer must not care which, and must only ever pass
 * back a cursor it was given.
 */
export type Cursor = number;

/**
 * A feed entry no runtime wrote, skipped by the read that met it: the task it names, when it names one, and why it is no entry, naming
 * where it is. The cursor the read returns is past it, so it is said once, by the read that met it, and never stops a reader.
 */
export type FeedRefusal = { taskId?: string; why: string };

/**
 * A journal that cannot be read or written. `reason` is set where the Task door refused the append (`appendRefusal`): a task is
 * filed once, under an id a file can be named by, written to only once filed, started at `attempts.length + 1`, and kept words for
 * that same attempt alone (`Said.ahead`). It is absent for a store's own failure.
 */
export class JournalError extends Schema.TaggedError<JournalError>()('JournalError', {
  taskId: Schema.String,
  message: Schema.String,
  reason: Schema.optional(Schema.Literals(APPEND_REFUSALS)),
}) {}

/**
 * The store, as a plain value — four methods, and the extension point for anything else.
 *
 * An application that already has a database implements this and keeps ONE store. Nothing in the
 * engine knows what is behind it: no SQL, no ORM, no migration ever reaches this package, and the
 * dependency runs one way only — the implementor imports the engine, never the reverse.
 *
 * A store keeps whole events (`PlainJournalOps`), or keeps each long text once beside its journals (`BodiedJournalOps`).
 */
export type JournalOps = PlainJournalOps | BodiedJournalOps;

/**
 * A store that keeps each event whole, as it is appended. `Journal.layer` hands it each event as JSON holds it (no key holds
 * `undefined`), and what it gives back must be what JSON can hold.
 */
export type PlainJournalOps = {
  /**
   * Write `event` to the task's record, and to the feed: every append, by every writer. An engine's pass skips a settled
   * task it has folded until the feed names it (`core/engine/memo.ts`), so an entry that reaches the record and not the feed is
   * not read by a running engine — only by the next one made.
   *
   * The write itself refuses, `AttemptOutOfOrder` with nothing written, a `starting` and a `said` with `ahead` whose attempt is not the
   * count of the task's starts plus one, judged inside the lock or the transaction that writes: the door asks the same just before
   * (`appendRefusal`), and a start can land between the two, after which the attempt's brief no longer holds what is kept for it.
   */
  readonly append: (taskId: string, event: Event) => Effect.Effect<void, JournalError>;
  readonly read: (taskId: string) => Effect.Effect<Event[], JournalError>;
  /**
   * Optional: as `read`, keeping nothing in memory of what it read: what a walk of every task reads each through, where `read` keeps a
   * journal a while for the pass that reads it again. A store that keeps none omits it, and a walk reads by `read`.
   */
  readonly readOnce?: (taskId: string) => Effect.Effect<Event[], JournalError>;
  readonly list: Effect.Effect<string[], JournalError>;
  /**
   * Optional: a stamp of every task's journal, by its id, read without its entries: one that moves with each append, and with a task
   * forgotten and filed again. A reader that keeps what it worked out of a journal reads it again only where its stamp moved
   * (`journalsKept`); a store that offers none has every journal read.
   */
  readonly stamps?: Effect.Effect<ReadonlyMap<string, string>, JournalError>;
  /**
   * Optional: for each journal the store put away where a read costs more, its stamp then and the JSON of what `journalSummaryOf` gave of
   * its entries, by task. A measure that knows nothing yet takes each whose stamp stands in place of reading the journal; a store that
   * omits it has each read.
   */
  readonly summaries?: Effect.Effect<ReadonlyMap<string, { readonly stamp: string; readonly summary: string }>, JournalError>;
  /**
   * Everything that has happened in this store since `after`, and where to resume.
   *
   * A cursor before the oldest line the store keeps has expired: the answer carries `expired`, the cursor the kept lines begin
   * after, and those lines, so a consumer that was away longer than the store keeps starts over from the journals. Pass 0 to read
   * the whole of the feed the store keeps. A cursor at or past the feed's end reads nothing
   * and answers the end, so `Number.MAX_SAFE_INTEGER` asks where the feed ends; a store with no feed written yet answers the cursor
   * it was given, which such a caller reads as 0.
   */
  readonly feed: (
    after: Cursor,
  ) => Effect.Effect<{ entries: FeedEntry[]; cursor: Cursor; refused?: FeedRefusal[]; forgotten?: number; expired?: Cursor }, JournalError>;
  /**
   * Optional: remove the tasks `taskIds`, their journals and every feed line naming them, each cursor keeping its place, so
   * that a read after a cursor says how many lines after it were forgotten (`forgotten`). Answers what the feed lost, where the
   * store keeps it in bytes. The caller asks first that each task is settled (`Engine.forget`): the store asks nothing.
   */
  readonly forget?: (taskIds: readonly string[]) => Effect.Effect<ForgottenFeed | undefined, JournalError>;
  /**
   * Optional: how many of the feed's lines name each task of `taskIds`, read once and resolving no body: each line whose `taskId` is
   * one of them, a line no runtime wrote included, since `forget` removes it too; a line forgotten is not counted, and a task with
   * none counts 0. A store that offers it answers from `forget` the lines it forgot of each task
   * (`ForgottenFeed.linesByTask`), so a count before a removal and the removal read the feed once between them.
   */
  readonly feedLines?: (taskIds: readonly string[]) => Effect.Effect<Readonly<Record<string, number>>, JournalError>;
  /**
   * Optional: call `onChange` when something has been appended, so a watcher can read instead of
   * poll. A store that cannot signal simply omits this and watchers fall back to a timer — the
   * same shape as everything else here, where a change is a HINT and re-reading is the mechanism.
   * Missing a signal costs latency and nothing else.
   */
  readonly subscribe?: (onChange: () => void) => () => void;
  /**
   * Optional: the tasks the engine's last pass left unsettled, which it reads again on every pass. A store may keep their journals in
   * memory, and those it read within its last few calls, and keeps no other. Given whole after each pass, so a call missed is corrected by
   * the next.
   */
  readonly warm?: (taskIds: readonly string[]) => void;
  /**
   * Optional: the settled marks the store holds (`SettledMark`), each of a task that settled and that the store vouches nothing was
   * appended to since its mark was written: a mark of a task that has been appended to since, or whose journal is gone, is not
   * answered. A store that answers a mark it did not check has a settled task skipped, until the feed names it, that is not settled.
   * A fresh engine's first pass skips these tasks without reading their journals. A store that omits it has every task folded.
   */
  readonly marked?: Effect.Effect<readonly SettledMark[], JournalError>;
  /**
   * Optional: keep a mark for each of `marks`, the tasks the engine's passes have skipped as settled, so a fresh engine's first pass
   * skips them. Given again on each pass that skips an unmarked task, so a write that failed is made by the next pass. A mark of a task
   * the store has no journal of is left out. `forget` drops the marks of the tasks it forgets.
   */
  readonly mark?: (marks: readonly SettledMark[]) => Effect.Effect<void, JournalError>;
  readonly bodies?: undefined;
};

/**
 * A store that keeps each long text once (`core/engine/bodies.ts`): `Journal.layer` puts each body in `bodies` before it appends
 * the entry that names it, so `append` is handed the entry as the store holds it, and `read` and `feed` give back what the store
 * holds, parsed, for the layer to read back.
 */
export type BodiedJournalOps = Omit<PlainJournalOps, 'append' | 'read' | 'readOnce' | 'feed' | 'bodies'> & {
  readonly bodies: BodyOps;
  /**
   * Write `entry` to the task's record, and to the feed, as `PlainJournalOps.append` does an event: an event with each body it
   * names in a reference's place (`split`), or one that names none.
   */
  readonly append: (taskId: string, entry: Event | StoredEvent) => Effect.Effect<void, JournalError>;
  readonly read: (taskId: string) => Effect.Effect<readonly unknown[], JournalError>;
  /** Optional: as `PlainJournalOps.readOnce`. */
  readonly readOnce?: (taskId: string) => Effect.Effect<readonly unknown[], JournalError>;
  readonly feed: (
    after: Cursor,
  ) => Effect.Effect<{ entries: readonly unknown[]; cursor: Cursor; forgotten?: number; expired?: Cursor }, JournalError>;
  /** Optional: where the store keeps a task's journal and the feed, named in the words of an entry no runtime wrote. */
  readonly located?: { readonly journal: (taskId: string) => string; readonly feed: string };
};

/**
 * A store as the runtime reads it: what `read` and `feed` give back is whatever the store holds, parsed, and is an event
 * only once `Journal.layer` has decoded it. A `JournalOps` is one; the files store is one that never says its lines are events.
 */
export type StoreOps = BodiedJournalOps | (Omit<PlainJournalOps, 'read' | 'feed'> & Pick<BodiedJournalOps, 'read' | 'feed' | 'located'>);

/**
 * What `sweep` found: the bodies it may remove and their bytes, the bodies it keeps, and those it removed and their bytes — fewer
 * than it may remove when a body was put again since it was listed.
 */
export type SweepReport = { removable: number; bytes: number; kept: number; removed: number; removedBytes: number };

/**
 * The Task door: the journal as the engine reads and writes it, whole events whatever the store keeps, each task by its `TaskId`
 * (`Journal.layer`). A store implements `JournalOps` with plain strings; the door brands what it gives back, nominally, so a journal
 * written under any id still reads (decision Q22), and holds a new filing's id to `taskIdRefusal`.
 * Exported only for the tests that import it.
 */
export type JournalShape = Omit<PlainJournalOps, 'append' | 'read' | 'readOnce' | 'list' | 'feed' | 'forget' | 'feedLines' | 'bodies'> & {
  /**
   * Write `event` to the task's record and the feed; a store that keeps bodies keeps a brief's text cut at `briefParts`. Refused,
   * with nothing written, where `appendRefusal` says (`JournalError.reason`).
   */
  readonly append: (taskId: TaskId, event: Event, briefParts?: readonly string[]) => Effect.Effect<void, JournalError>;
  readonly read: (taskId: TaskId) => Effect.Effect<Event[], JournalError>;
  readonly list: Effect.Effect<TaskId[], JournalError>;
  /** As `PlainJournalOps.feed`, each entry's task branded. */
  readonly feed: (
    after: Cursor,
  ) => Effect.Effect<
    { entries: TaskFeedEntry[]; cursor: Cursor; refused?: FeedRefusal[]; forgotten?: number; expired?: Cursor },
    JournalError
  >;
  /** As `PlainJournalOps.forget`. */
  readonly forget?: (taskIds: readonly TaskId[]) => Effect.Effect<ForgottenFeed | undefined, JournalError>;
  /** As `PlainJournalOps.feedLines`. */
  readonly feedLines?: (taskIds: readonly TaskId[]) => Effect.Effect<Readonly<Record<string, number>>, JournalError>;
  /**
   * The bodies no journal and no feed entry names, put before the grace (`BODY_GRACE_MS`): counted, and removed with `yes`. A
   * store that keeps no bodies has none.
   */
  readonly sweep: (options?: { yes?: boolean }) => Effect.Effect<SweepReport, JournalError>;
  /** Remove one body: refused (`BodyRefused`) while a journal or the feed names it, within the grace, or when there is none. */
  readonly removeBody: (ref: BodyRef) => Effect.Effect<void, JournalError | BodyRefused>;
};

const isEvent = Schema.is(StoredEventSchema);
const isFeedEntry = Schema.is(StoredFeedEntrySchema);

/**
 * A store's entries as events, the very objects it gave: a decoded struct comes back with its keys in the schema's order, and
 * the order of `config.claude` is the order of the flags on Claude Code's command line, so the schema is asked whether they
 * are events (`Schema.is`) and decodes only to say why not. One entry no runtime wrote fails the read, naming it: the task cannot
 * be folded without it. An entry the schema passed once is not asked again: a store that holds a task's entries between reads gives
 * the same objects back, so a held journal costs the schema only what was appended to it.
 * @param taskId The task whose journal `raw` is.
 * @param raw The entries the store gave.
 * @param located Where the store keeps the journal, for the words of a refusal.
 * @param checked The entries the schema passed already, by identity.
 */
const decodeEvents = (taskId: string, raw: readonly unknown[], located: StoreOps['located'], checked: WeakSet<object>) => {
  if (eventsIn(raw, checked)) return Effect.succeed(raw);
  const index = raw.findIndex((entry) => !isEvent(entry));
  const where = `${taskId}'s journal${located ? ` (${located.journal(taskId)})` : ''}, entry ${index + 1}`;
  const message = entryWords(where, raw[index], StoredEventSchema, false);
  return Effect.fail(new JournalError({ taskId, message }));
};

/** Whether `entry` is an event, an object already in `checked` taken as one and an object found one added to it. */
const passed = (entry: unknown, checked: WeakSet<object>) => {
  if (typeof entry !== 'object' || entry === null) return isEvent(entry);
  if (checked.has(entry)) return true;
  if (!isEvent(entry)) return false;
  checked.add(entry);
  return true;
};

/** Whether every entry of `raw` is an event (`passed`). */
const eventsIn = (raw: readonly unknown[], checked: WeakSet<object>): raw is readonly StoredEvent[] =>
  raw.every((entry) => passed(entry, checked));

/** Reads a stored entry back (`resolver` in `bodies.ts`), a failure said in the words of where the entry is. */
type Resolve = ReturnType<typeof resolver>;

/** Why the feed entry `entry`, at `where`, is no runtime's, and the task it names when it names one. */
const feedRefusalOf = (where: string, entry: unknown) => {
  const taskId = typeof entry === 'object' && entry !== null && 'taskId' in entry ? entry.taskId : undefined;
  return {
    ...(typeof taskId === 'string' ? { taskId } : {}),
    why: entryWords(where, entry, StoredFeedEntrySchema, true),
  };
};

/**
 * A store's feed entries, those no runtime wrote left out: each is skipped with why (`FeedRefusal`), and the cursor is past it all the
 * same, so one entry nobody can read stops no reader and no pass. The task it names, when it names one, is still named: its journal is
 * read again, and says for itself whether it reads. An entry naming a body that does not read back is skipped the same way.
 */
const decodeFeed = Effect.fn('decodeFeed')(function* (
  raw: readonly unknown[],
  after: Cursor,
  located: StoreOps['located'],
  bodies: Resolve,
) {
  const entries: TaskFeedEntry[] = [];
  const refused: FeedRefusal[] = [];
  for (const [index, entry] of raw.entries()) {
    const where = `the feed${located ? ` (${located.feed})` : ''}, entry ${index + 1} read from cursor ${after}`;
    if (isFeedEntry(entry)) {
      const read = yield* Effect.result(bodies.resolve(entry.event));
      if (Result.isSuccess(read)) entries.push({ taskId: TaskId.read(entry.taskId), event: upgrade(read.success) });
      else refused.push({ taskId: entry.taskId, why: `${where} ${read.failure.message}` });
      continue;
    }
    refused.push(feedRefusalOf(where, entry));
  }
  return { entries, refused };
});

/** A task's stored entries read back, a failure naming the task's journal, the entry and what to do. */
const resolveEvents = (taskId: string, stored: readonly StoredEvent[], located: StoreOps['located'], bodies: Resolve) =>
  bodies.needed(stored)
    ? Effect.forEach(stored, (entry, index) =>
        bodies.resolve(entry).pipe(
          Effect.mapError(
            (error) =>
              new JournalError({
                taskId,
                message: `${taskId}'s journal${located ? ` (${located.journal(taskId)})` : ''}, entry ${index + 1}, ${error.message}`,
              }),
          ),
        ),
      )
    : Effect.succeed(stored as readonly Resolved[]);

/** Harness arguments `upgrade` put together from ones already read as such: the same object, typed. */
const argsOf = (config: Record<string, unknown>) =>
  Schema.is(HarnessArgsSchema)(config) ? config : Schema.decodeUnknownSync(HarnessArgsSchema)(config);

/** A stored `filed` event with its `priority` kept only when it is a whole number. */
const weighed = (event: Extract<Resolved, { kind: 'filed' }>) => {
  const { priority, ...unweighed } = event;
  return typeof priority === 'number' && Number.isInteger(priority) ? { ...unweighed, priority } : unweighed;
};

/** A stored usage in the shape the runtime reads: its responses by today's name, where one given by it is kept. */
const usageOf = <U extends { turns?: number; responses?: number }>(usage: U) => {
  const { turns, ...rest } = usage;
  return turns === undefined || rest.responses !== undefined ? rest : { ...rest, responses: turns };
};

/**
 * A stored end in the shape the runtime reads: a former `done` as `succeeded`, a former `budget` reason as the harness's end at it,
 * a former reason (`FORMER_REASONS`) as the harness's end with no statement, whether it closed out by today's name, its usage's
 * responses by today's, and an end that says `skills` and no `denials` as denied nothing (`[]`): the reader that says skills read
 * the same stream for denials, and dropped an empty list of them.
 */
const upgradedEnd = (event: Extract<Resolved, { kind: 'ended' }>) => {
  const { stated, usage, ...rest } = event;
  const observed = event.observed === 'done' ? 'succeeded' : event.observed;
  const closedOut = rest.closedOut ?? stated;
  const end = {
    ...rest,
    observed,
    ...(closedOut === undefined ? {} : { closedOut }),
    ...(usage === undefined ? {} : { usage: usageOf(usage) }),
    ...(rest.skills !== undefined && rest.denials === undefined ? { denials: [] } : {}),
  };
  if (end.reason === 'budget') return { ...end, reason: 'harness', limit: 'budget' } satisfies Event;
  if (isFormer(end.reason)) return { ...end, reason: 'harness', closedOut: false, former: end.reason } satisfies Event;
  return { ...end, reason: end.reason } satisfies Event;
};

/** Whether `reason` is one an older runtime gave an end that today's are no word for (`FORMER_REASONS`). */
const isFormer = (reason: string): reason is FormerReason => (FORMER_REASONS as readonly string[]).includes(reason);

/** A turn's arguments with those taken away (`TAKEN_ARGS`) out: the same object where it has none, and none where nothing is left. */
const takenOut = (config: Record<string, unknown>) => {
  if (!Object.keys(TAKEN_ARGS).some((key) => Object.hasOwn(config, key))) return config;
  const kept = Object.entries(config).filter(([key]) => !Object.hasOwn(TAKEN_ARGS, key));
  return kept.length ? Object.fromEntries(kept) : undefined;
};

/**
 * An event in the shape the runtime reads, whatever shape it was written in. Nothing on disk is rewritten: the journal is
 * append-only, and a line is what was said when it was said, so a change to an event's shape is made where it is read.
 *
 * The former shapes a journal an older runtime wrote may carry, and what each is read as:
 *
 * - A `filed` event with any of the harness's arguments (`HARNESS_ARGS`) at its top level, beside the task's own fields:
 *   they are moved under `config` (`harness/args.ts`), where a value already there is kept, since `config` is the newer
 *   word. So `fold` reads one shape, and a store holding tasks filed in both shapes lists them alike.
 * - The spend cap as the runtime's own field, `budgetUsd`: on a `filed` event it is lifted as above, being one of the
 *   harness's arguments; on an `input` it is moved under that turn's `config`.
 * - An end's reason `budget`: read as the harness ending the session at a limit its configuration set, `reason:
 *   'harness'` with `limit: 'budget'`.
 * - An end observed `done`, the word an older runtime recorded an end the harness vouched for with: read as `succeeded`, the
 *   outcome every end is recorded in now.
 * - A former harness argument that a flag of Claude Code's replaces (`FORMER_ARGS`: `remoteControl`, a bridge to
 *   claude.ai), under `config` or at a `filed` event's top level: moved into `config.claude` — `true` as the flag, where a
 *   flag already in `claude` is kept, and `false`, which asked for nothing, dropped. So a task filed bridged is bridged
 *   again on its next attempt.
 * - A harness argument taken away with nothing in its place (`TAKEN_ARGS`: `background`, which ran a session as `claude --bg`;
 *   `projectMcp`, `projectMcpFrom` and the first's older name `checkoutMcp`, which chose servers of a checkout's `.mcp.json`), under a
 *   `filed` or an `input` event's `config` or at a `filed` event's top level: dropped, so the task's next attempt runs as this
 *   runtime runs it — a job, or, filed `restartPolicy: 'Always'`, a long-lived session held attached, with the servers of its
 *   `mcp` alone. The schema still reads each (`event-schema.ts`).
 * - A `filed` event's `priority` that is not a whole number — `null`, as JSON writes a `NaN` an older runtime took: left out,
 *   so the task waits at 0.
 * - An end's `stated`, the former name of whether the closing statement its task asked for came: read as `closedOut`, where
 *   one already there is kept, since it is the newer word.
 * - An end's reason the runtime once judged by itself (`FORMER_REASONS`: `unsigned`, a session that ended with no closing
 *   statement where its task asked for one): read as the harness's end, `reason: 'harness'` with `closedOut: false`, its
 *   outcome as written and that reason kept as `former`, so the layer above still tells such an end apart.
 * - A usage's `turns`, on an `ended`, a `measured` or a `counted` event: read as `responses`, the model's responses it counted.
 * - An end that says `skills` and no `denials`, as a reader that dropped an empty list of denials wrote it: read as `denials: []`,
 *   measured and none denied, since the stream that says skills is the one denials are read from. An end that says neither is left
 *   as it is: not measured. */
const upgrade = (event: Resolved) => {
  if (event.kind === 'input') return upgradedInput(event) satisfies Event;
  if (event.kind === 'ended') return upgradedEnd(event) satisfies Event;
  if (event.kind === 'measured' || event.kind === 'counted') {
    return ('turns' in event.usage ? { ...event, usage: usageOf(event.usage) } : event) satisfies Event;
  }
  if (event.kind !== 'filed') return event satisfies Event;
  return upgradedFiled(event) satisfies Event;
};

/** A stored answer in the shape the runtime reads: its arguments with those taken away out, and a cap beside its `config` under it. */
const upgradedInput = (event: Extract<Resolved, { kind: 'input' }>) => {
  const { budgetUsd, config: given, ...said } = event;
  const config = given && takenOut(given);
  const kept = config === undefined ? undefined : argsOf(config);
  if (budgetUsd !== undefined) return { ...said, config: { budgetUsd, ...kept } };
  return kept === undefined ? said : { ...said, config: kept };
};

/** A stored filing in the shape the runtime reads: its arguments under `config`, and a former one moved. */
const upgradedFiled = (event: Extract<Resolved, { kind: 'filed' }>) => {
  const filed = weighed(event);
  const legacy: Record<string, unknown> = filed;
  const formerKeys = [...Object.keys(FORMER_ARGS), ...Object.keys(TAKEN_ARGS)];
  const moved = [...HARNESS_ARGS, ...formerKeys].filter((key) => Object.hasOwn(legacy, key));
  const given: Record<string, unknown> = filed.config ?? {};
  const former = formerKeys.filter((key) => Object.hasOwn(given, key));
  if (!moved.length && !former.length) return filed;
  const lifted: Record<string, unknown> = {};
  const { config: _, ...rest } = filed;
  const left: Record<string, unknown> = rest;
  for (const key of moved) {
    if (legacy[key] !== undefined) lifted[key] = legacy[key];
    delete left[key];
  }
  const config = formerArgsOut({ ...lifted, ...given }, filed.config?.claude);
  return { ...rest, ...(Object.keys(config).length ? { config: argsOf(config) } : {}) };
};

/**
 * `config` with its former arguments out (`upgrade`): each that a flag of Claude Code's replaces moved into `claude` (`FORMER_ARGS`),
 * where a flag already in `claude` is kept, and each taken away with nothing in its place dropped (`TAKEN_ARGS`).
 */
const formerArgsOut = (config: Record<string, unknown>, claude: object | undefined) => {
  const flags: Record<string, unknown> = {};
  for (const [key, flag] of Object.entries(FORMER_ARGS)) {
    if (config[key] === true) flags[flag] = true;
    delete config[key];
  }
  for (const key of Object.keys(TAKEN_ARGS)) delete config[key];
  if (Object.keys(flags).length) config.claude = { ...flags, ...claude };
  return config;
};

/** A line as its JSON, or as its text where it is none — a write cut short — for the decoder to refuse by place. */
const parsed = (line: string) => Option.getOrElse(jsonOf(line), () => line);

/** A line's text decoded as JSON, or none where it is not. */
const jsonOf = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/** The bytes of `file` from `from` to `to`, in one positioned read, counted. */
const span = (file: string, from: number, to: number) => {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(to - from);
    const read = fs.readSync(fd, buf, 0, buf.length, from);
    countRead(read);
    return buf.subarray(0, read);
  } finally {
    fs.closeSync(fd);
  }
};

/** What a journal reader keeps of one file: its identity, the end of its last complete line, its time there, and the entries before it. */
type Kept = { dev: number; ino: number; offset: number; mtimeMs: number; entries: readonly unknown[] };

/**
 * A reader of journal files that reads each warm file only for what was appended since it last read it: it keeps, per warm file, the
 * file's identity (`dev`, `ino`), the byte offset of the end of its last complete line, its `mtimeMs` there and the entries up to it,
 * until the file is no longer named warm. A file not warm is read whole and nothing of it is kept, and before the first `warm` none is.
 * One `stat` per read decides:
 *
 * - the same file, of the size and time kept: the kept entries, nothing read;
 * - the same file grown: only the bytes past the offset;
 * - another file, a shorter one, or one of the same size at another time: the whole file, kept afresh;
 * - no file: `[]`, and nothing kept.
 *
 * A last line with no newline yet — a write cut short — is returned as its text and not kept: the offset never passes it. A journal
 * is appended to, never edited: one edited in place to a longer length is read from the old offset, so a hand edit replaces the file
 * by rename.
 *
 * Exported only for the tests that import it.
 */
export const journalReader = () => {
  const kept = new Map<string, Kept>();
  let warm: ReadonlySet<string> = new Set();
  const read = (file: string) => {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat) {
      kept.delete(file);
      return [];
    }
    const was = kept.get(file);
    const same = was !== undefined && was.dev === stat.dev && was.ino === stat.ino;
    if (same && stat.size === was.offset && stat.mtimeMs === was.mtimeMs) return [...was.entries];
    const from = same && stat.size > was.offset ? was.offset : 0;
    const buf = span(file, from, stat.size);
    const end = buf.lastIndexOf(0x0a) + 1;
    const lines = buf.subarray(0, end).toString('utf8').split('\n').filter(Boolean).map(parsed);
    const entries = from > 0 && was ? [...was.entries, ...lines] : lines;
    if (warm.has(file)) kept.set(file, { dev: stat.dev, ino: stat.ino, offset: from + end, mtimeMs: stat.mtimeMs, entries });
    const partial = buf.subarray(end).toString('utf8');
    return partial ? [...entries, parsed(partial)] : [...entries];
  };
  return {
    read,
    /** Names the files whose entries are kept from now on, and drops the entries of every other. */
    warm: (files: readonly string[]) => {
      warm = new Set(files);
      for (const file of kept.keys()) if (!warm.has(file)) kept.delete(file);
    },
    /** How many files' entries are kept. */
    held: () => kept.size,
  };
};

/** The words of an append to `taskId`, whose journal `file` is not there: forgotten, or never filed. */
const forgottenWords = (taskId: string, file: string) =>
  `${taskId} has no journal (${file}): it was forgotten, or never filed, and is not written to again. File a new task.`;

/** The words of a filing of `taskId`, whose journal `file` is there already. */
const filedWords = (taskId: string, file: string) =>
  `${taskId} is filed already (${file}), and a task is filed once. File the new task under another id, or leave \`id\` out.`;

/** Whether an entry a store holds is a start, read off the store as it is: a journal no runtime wrote is refused by its read. */
const isStart = (entry: unknown) => typeof entry === 'object' && entry !== null && 'kind' in entry && entry.kind === 'starting';

/**
 * Why a start, or words kept for an attempt, is out of its attempts' order among the entries `held` reads, by the door's own rule
 * (`appendRefusal`); `undefined` for any other entry, for which nothing is read.
 */
const outOfOrder = (event: Event | StoredEvent, held: () => readonly unknown[]) =>
  event.kind === 'starting' || (event.kind === 'said' && event.ahead === true)
    ? appendRefusal(undefined, event, { journal: true, started: held().filter(isStart).length })
    : undefined;

/** A refusal's words, led by the task it refused, where its own words do not name it. */
const refusalWords = (taskId: string, refusal: { reason: AppendRefusalReason; message: string }) =>
  refusal.reason === 'MalformedId' ? refusal.message : `${JSON.stringify(taskId)}: ${refusal.message}`;

/**
 * The Task door's check of one append (`appendRefusal`), on the task as the store holds it: a refusal fails before the store is
 * written. The store is read as it is, not decoded, so a check costs no body and no upgrade.
 */
const appendChecked = (ops: StoreOps, taskId: TaskId, event: Event) =>
  ops.read(taskId).pipe(
    Effect.flatMap((held) => {
      const refusal = appendRefusal(event.kind === 'filed' ? taskIdRefusal(taskId) : undefined, event, {
        journal: held.length > 0,
        started: held.filter(isStart).length,
      });
      return refusal
        ? Effect.fail(new JournalError({ taskId, reason: refusal.reason, message: refusalWords(taskId, refusal) }))
        : Effect.void;
    }),
  );

/** A refusal of a store's bodies as the journal's: a failing store said in its words. */
const asJournal = (error: { _tag: string; message: string }) => new JournalError({ taskId: '*', message: error.message });

/** Puts the bodies `event` names, then appends the entry naming them: a line never names a body not yet kept. */
const appendSplit = (ops: BodiedJournalOps, taskId: TaskId, event: Event, briefParts?: readonly string[]) => {
  const { entry, bodies } = split(event, briefParts);
  return Effect.forEach(bodies, ([ref, text]) => ops.bodies.put(ref, text), { discard: true }).pipe(
    Effect.mapError((error) => new JournalError({ taskId, message: error.message })),
    Effect.andThen(ops.append(taskId, entry)),
  );
};

/** The answer to a store that keeps no bodies, asked to remove one. */
const noBodies = (ref: unknown) =>
  Effect.fail(
    new BodyRefused({ reason: 'UnknownBody', message: `This store keeps no bodies, so there is no body ${String(ref)} to remove.` }),
  );

/**
 * What an append says of itself, on its span and its log: its `task`, its event's `kind`, and its `attempt` where the event has one.
 * Exported only for the tests that import it.
 * @param taskId The id of the task appended to.
 * @param event The event appended.
 */
export const appendFields = (taskId: string, event: Event) => ({
  task: taskId,
  kind: event.kind,
  ...('attempt' in event ? { attempt: event.attempt } : {}),
});

/**
 * The event as JSON holds it, so every store is handed what the files store writes. The decoder gives `unknown`, and the cast
 * to `Event` is true: JSON drops only keys holding `undefined`, which no `Event` requires.
 * @param event The event to hand a store.
 */
const asStored = (event: Event) => Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown))(JSON.stringify(event)) as Event;

/**
 * `append`, in a span of its own, `append`, under the verb that wrote it, annotated with `appendFields`; once written, it is
 * said at `Debug`, the event's kind, annotated the same. The runtime's journal at `Debug` is its log.
 */
const appendSaid = (append: JournalShape['append']) =>
  Effect.fn('append')(function* (taskId: TaskId, event: Event, briefParts?: readonly string[]) {
    const fields = appendFields(taskId, event);
    yield* Effect.annotateCurrentSpan(fields);
    yield* append(taskId, event, briefParts);
    yield* Effect.logDebug(event.kind).pipe(Effect.annotateLogs(fields));
  });

/**
 * The feed under `root` rotated by its size when its head holds a file's worth of lines (`fileBytes`), after an append let the feed's
 * lock go. The size of the head file stands in here for `feedBound`'s `due` (one stat, no read, and a head never rotated has no header, so
 * it waits at most a header past the bound): `rotateFeed` decides again under the lock by `feedBound`, and renames nothing when the
 * head is not due. A rotation that fails is logged, never failed: the append was written, and the next append goes again.
 * @param root The store's folder.
 * @param lockWaitMs How long the rotation waits for the feed's lock, in milliseconds.
 * @param fileBytes How much of the feed one file holds.
 */
const rotatedBySize = (root: string, lockWaitMs: number, fileBytes: number) =>
  Effect.suspend(() => {
    const due = Effect.sync(() => {
      try {
        return fs.statSync(path.join(root, 'feed.jsonl')).size >= fileBytes + HEADER_BYTES;
      } catch {
        return false;
      }
    });
    const rotate = Effect.try({
      try: () => void rotateFeed(root, new Set(), () => {}, lockWaitMs, fileBytes),
      catch: (cause) => cause,
    }).pipe(
      Effect.catch((cause) =>
        Effect.logWarning(
          `the feed's size rotation failed, and the next append goes again: ${cause instanceof Error ? cause.message : String(cause)}`,
        ),
      ),
    );
    return Effect.flatMap(due, (is) => (is ? rotate : Effect.void));
  });

export class Journal extends Context.Service<Journal, JournalShape>()('engine/Journal') {
  /**
   * Any implementation becomes a Layer. This is the only way a store reaches the engine — and so where what a store gives
   * back is decoded (`event-schema.ts`): an entry no runtime wrote in a task's journal fails that task's read with a
   * `JournalError` that names it, and one in the feed is skipped, said on the read's `refused`; where a store that keeps bodies
   * has each named body put before the entry naming it, and each entry read back as the event appended (`bodies.ts`); and
   * where an event in a former shape is read in the one the runtime reads (`upgrade`), whoever's store it is; and where every
   * append is traced and logged (`appendSaid`); and where each event is handed to the store as JSON holds it (`asStored`), so
   * a store keeps, and gives back, only what JSON can hold.
   * @param ops The store the engine reads and writes through.
   * @param options What a test shortens: `bodyCacheBytes`, the bytes of memory the resolver's texts may hold (`BODY_CACHE_BYTES` if none).
   */
  static layer = (ops: StoreOps, options: { bodyCacheBytes?: number } = {}) => {
    const bodied = ops.bodies ? ops : undefined;
    const bodies = resolver(bodied?.bodies, options.bodyCacheBytes);
    const checked = new WeakSet();
    return Layer.succeed(Journal)(
      Journal.of({
        list: ops.list.pipe(Effect.map((ids) => ids.map(TaskId.read))),
        ...(ops.subscribe ? { subscribe: ops.subscribe } : {}),
        ...(ops.warm ? { warm: ops.warm } : {}),
        ...(ops.marked ? { marked: ops.marked } : {}),
        ...(ops.mark ? { mark: ops.mark } : {}),
        ...(ops.forget ? { forget: ops.forget } : {}),
        ...(ops.feedLines ? { feedLines: ops.feedLines } : {}),
        append: appendSaid((taskId, given, briefParts) => {
          const event = asStored(given);
          return appendChecked(ops, taskId, event).pipe(
            Effect.andThen(bodied ? appendSplit(bodied, taskId, event, briefParts) : ops.append(taskId, event)),
          );
        }),
        read: (taskId) =>
          ops.read(taskId).pipe(
            Effect.flatMap((raw) => decodeEvents(taskId, raw, ops.located, checked)),
            Effect.flatMap((stored) => resolveEvents(taskId, stored, ops.located, bodies)),
            Effect.map((events) => events.map(upgrade)),
          ),
        feed: (after) =>
          ops.feed(after).pipe(
            Effect.flatMap(({ entries, cursor, forgotten, expired }) =>
              Effect.map(decodeFeed(entries, after, ops.located, bodies), ({ entries: read, refused }) => ({
                entries: read,
                cursor,
                ...(refused.length ? { refused } : {}),
                ...(forgotten ? { forgotten } : {}),
                ...(expired ? { expired } : {}),
              })),
            ),
          ),
        sweep: (options) =>
          bodied
            ? sweep(bodied, options).pipe(Effect.mapError(asJournal))
            : Effect.succeed({ removable: 0, bytes: 0, kept: 0, removed: 0, removedBytes: 0 }),
        removeBody: (ref) =>
          bodied ? removeBody(bodied, ref).pipe(Effect.catchTag('BodyError', (error) => Effect.fail(asJournal(error)))) : noBodies(ref),
      }),
    );
  };

  /** Files under `root`, which is required: with none a journal would be written into the person's own `~/.agent-engine`. */
  static files = (root: string) => Journal.layer(Journal.filesOps(root));

  /**
   * The same implementation as a plain value, for a caller that needs its optional `subscribe`. A line is read as its JSON,
   * or as its text where it is none — a write cut short — for the decoder to refuse by place. A task's journal is read through
   * one `journalReader`, which keeps only the journals the engine's pass names warm (`warm`): a read of one costs a `stat` and the bytes
   * appended since this value last read it, and a read of any other costs the whole file.
   *
   * `lockWaitMs` is how long a write waits for the feed's lock before it refuses naming its holder, by default the shipped
   * `FEED_LOCK_WAIT_MS`: a parameter so that a test of what a held lock does can shorten it rather than wait the shipped one out.
   *
   * `fileBytes` is how much of the feed one file holds, by default the shipped `FEED_FILE_BYTES`: the head is rotated once it holds
   * that much, and every rotation keeps that much of the history, so a test shortens it rather than append 16 MiB.
   */
  static filesOps = (root: string, lockWaitMs = FEED_LOCK_WAIT_MS, fileBytes = FEED_FILE_BYTES) => {
    const dir = path.join(root, 'tasks');
    const file = (id: string) => path.join(dir, `${id}.jsonl`);
    const feedFile = path.join(root, 'feed.jsonl');
    const fail = (taskId: string) => (cause: unknown) =>
      new JournalError({ taskId, message: cause instanceof Error ? cause.message : String(cause) });
    const journals = journalReader();
    const marks = filesMarks(root, file, lockWaitMs);

    return {
      bodies: filesBodies(root),
      located: { journal: file, feed: feedFile },
      /**
       * The task's journal, then the feed, in the one call every writer makes, so no writer can forget the feed, holding the
       * feed's lock (`withFeedLock`), so no rotation drops a line written meanwhile. The task file is the source of truth; the
       * feed is its index. Under the lock still, so two writers cannot both pass the door's check (`appendRefusal`): refused
       * `NotFiled` for a task with no journal, but by its `filed`, since a task forgotten is not written to again; and refused
       * `FiledTwice` for a `filed` to a task that has one, the filing being an exclusive create; and refused `AttemptOutOfOrder` for a
       * start, or words kept for an attempt, that is not the next (`outOfOrder`). Once the lock is let go, a head that
       * holds a file's worth of lines is rotated (`rotateFeed`), and a rotation that fails is logged and tried again by the next
       * append: the append itself was written.
       */
      append: (taskId, event) =>
        Effect.try({
          try: () => {
            withFeedLock(
              root,
              () => {
                fs.mkdirSync(dir, { recursive: true });
                const held = fs.existsSync(file(taskId));
                if (event.kind !== 'filed' && !held)
                  throw new JournalError({ taskId, reason: 'NotFiled', message: forgottenWords(taskId, file(taskId)) });
                if (event.kind === 'filed' && held)
                  throw new JournalError({ taskId, reason: 'FiledTwice', message: filedWords(taskId, file(taskId)) });
                const refusal = outOfOrder(event, () => journals.read(file(taskId)));
                if (refusal) throw new JournalError({ taskId, reason: refusal.reason, message: refusalWords(taskId, refusal) });
                fs.appendFileSync(file(taskId), JSON.stringify(event) + '\n');
                countWrite();
                fs.appendFileSync(feedFile, JSON.stringify({ taskId, event }) + '\n');
                countWrite();
              },
              lockWaitMs,
            );
          },
          catch: (cause) => (cause instanceof JournalError ? cause : fail(taskId)(cause)),
        }).pipe(Effect.andThen(rotatedBySize(root, lockWaitMs, fileBytes))),
      read: (taskId) => Effect.try({ try: () => journals.read(file(taskId)), catch: fail(taskId) }),
      warm: (taskIds) => journals.warm(taskIds.map(file)),
      marked: Effect.try({ try: () => marks.marked(), catch: fail('*') }),
      mark: (taken) => Effect.try({ try: () => marks.mark(taken), catch: fail('*') }),
      list: Effect.try({
        try: () =>
          fs.existsSync(dir)
            ? fs
                .readdirSync(dir)
                .filter((f) => f.endsWith('.jsonl'))
                .map((f) => f.slice(0, -6))
                .sort()
            : [],
        catch: fail('*'),
      }),

      /**
       * The feed after `after` to its last complete line (`readFeed`): a reader never consumes half an entry, the cursor never
       * advances past what was read, and a rotation moves no cursor.
       */
      feed: (after) => Effect.try({ try: () => readFeed(root, after), catch: fail('*') }),
      /** Each task's lines in the feed, counted off one read of it (`feedLinesOf`). */
      feedLines: (taskIds) => Effect.try({ try: () => feedLinesOf(root, taskIds), catch: fail('*') }),
      /** The tasks' lines out of the feed (`rotateFeed`), each task's counted, then, under the feed's lock still, their journals. */
      forget: (taskIds) =>
        Effect.try({
          try: () =>
            rotateFeed(
              root,
              new Set(taskIds),
              () => {
                for (const id of taskIds) fs.rmSync(file(id), { force: true });
                marks.without(taskIds);
              },
              lockWaitMs,
              fileBytes,
            ),
          catch: fail('*'),
        }),

      /**
       * `fs.watch` on the directory holding the feed, which the OS signals on a write to the file: not the mechanism — `feed`
       * is — only what skips the wait. A directory that cannot be watched gives no signal.
       */
      subscribe: (onChange) => {
        try {
          fs.mkdirSync(root, { recursive: true });
          const watcher = fs.watch(root, (_e, name) => {
            if (!name || name === 'feed.jsonl') onChange();
          });
          return () => watcher.close();
        } catch {
          return () => {};
        }
      },
    } satisfies BodiedJournalOps as BodiedJournalOps;
  };

  /**
   * In memory, for tests: a store that keeps bodies, or, given `bodies: false`, one that keeps each event whole, as an
   * implementor's plain store does.
   */
  static test = ({ bodies = true }: { bodies?: boolean } = {}) => {
    const store = new Map<string, unknown[]>();
    const feed: ({ taskId: string; event: unknown } | undefined)[] = [];
    const kept: BodyOps = memoryBodies();
    const marked = new Map<string, SettledMark & { bytes: number }>();
    const append = (taskId: string, event: unknown) =>
      Effect.sync(() => {
        store.set(taskId, [...(store.get(taskId) ?? []), event]);
        feed.push({ taskId, event });
      });
    const reads = {
      read: (taskId: string) => Effect.sync(() => [...(store.get(taskId) ?? [])]),
      list: Effect.sync(() => [...store.keys()].sort()),
      /** The cursor is an index into the feed rather than a byte offset: the same contract, a forgotten line a hole kept in place. */
      feed: (after: Cursor) =>
        Effect.sync(() => {
          const rest = feed.slice(after);
          const entries = rest.filter((entry) => entry !== undefined);
          const forgotten = rest.length - entries.length;
          return { entries, cursor: feed.length, ...(forgotten ? { forgotten } : {}) };
        }),
      /** Each task's lines in the feed, a hole not counted, as the files store counts them. */
      feedLines: (taskIds: readonly string[]) =>
        Effect.sync(() => Object.fromEntries(taskIds.map((id) => [id, feed.filter((entry) => entry?.taskId === id).length]))),
      /** The tasks' journals gone, and each of their lines a hole: no bytes to say. */
      forget: (taskIds: readonly string[]) =>
        Effect.sync(() => {
          for (const id of taskIds) {
            store.delete(id);
            marked.delete(id);
          }
          feed.forEach((entry, i) => {
            if (entry && taskIds.includes(entry.taskId)) feed[i] = undefined;
          });
          return undefined;
        }),
    };
    const marks = {
      marked: Effect.sync(() => [...marked.values()].flatMap((line) => markOf(line, store.get(line.taskId)?.length) ?? [])),
      mark: (taken: readonly SettledMark[]) =>
        Effect.sync(() => {
          for (const { taskId, attempts } of taken) {
            const bytes = store.get(taskId)?.length;
            if (bytes !== undefined) marked.set(taskId, { taskId, attempts, bytes });
          }
        }),
    };
    const ops = { ...reads, ...marks, append };
    return Journal.layer(bodies ? { ...ops, bodies: kept } : ops);
  };
}
