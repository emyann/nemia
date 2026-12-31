/**
 * The engine's `forget` verb, and what refuses it: settled tasks' journals, the files their harness keeps of each session, and
 * their lines in the feed, removed together, or, without `yes`, counted.
 */
import { REFUSAL_REASONS, type RefusalReason } from '../core/refusal-reasons.ts';
import type { Harnessed } from './harnessed.ts';
import fs from 'node:fs';
import { Effect, Schema } from 'effect';
import { nameFor, own, type Event, type State } from '../core/index.ts';
import { Journal, type JournalError, type StoreOps } from '../core/engine/index.ts';
import type { RunnerError } from '../harness/index.ts';
import type { SeamOps } from '../a2a/index.ts';
import { TaskId } from '../core/model.ts';
import { settledTasksOf, type Go, type Held } from './settled.ts';
import type { RecordsReport, SessionRecords } from './records.ts';

/** Why `forget` removed nothing: an argument it does not take, or a task it cannot forget, named by `taskId`. */
export class ForgetRefused extends Schema.TaggedError<ForgetRefused>()('ForgetRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  taskId: Schema.optional(Schema.String),
  message: Schema.String,
}) {}

/**
 * What `forget` removed, or without `yes` would remove: per task its journal's bytes, its lines in the feed, and per session the
 * files its harness keeps and what it leaves, a record of the harness's own among it, with `records`, given `records: true`, what became
 * of the session's records as `removeRecords` says it; and, once removed, what the feed lost in bytes where the store keeps it so.
 */
export type ForgetReport = {
  forgotten: boolean;
  tasks: {
    taskId: string;
    journalBytes: number;
    feedLines: number;
    sessions: { name: string; files: string[]; left: string[]; records?: SessionRecords[] }[];
  }[];
  feed?: { linesForgotten: number; bytesForgotten: number };
};

const NOTHING = 'nothing was forgotten';

const refuse = (reason: RefusalReason, message: string, taskId?: string) => Effect.fail(new ForgetRefused({ reason, taskId, message }));

/** Why `forget` will not take `args`, or `undefined` for a list of one or more task ids and nothing or `{ yes, records }`, booleans. */
const argumentRefusal = (args: readonly unknown[]) => {
  const [taskIds, options] = args;
  const ids = Array.isArray(taskIds) && taskIds.length > 0 && taskIds.every((id) => typeof id === 'string' && id !== '');
  const taken =
    options === undefined ||
    (typeof options === 'object' &&
      options !== null &&
      Object.entries(options).every(
        ([key, given]) => ['yes', 'records'].includes(key) && (given === undefined || typeof given === 'boolean'),
      ));
  if (args.length >= 1 && args.length <= 2 && ids && taken) return undefined;
  return `takes the ids of settled tasks, a list of one or more strings, and \`{ yes: true }\` to remove them, or nothing more to count what would go, with \`records: true\` beside it for their sessions' records too; it was handed ${args.map((a) => JSON.stringify(a)).join(', ')}: ${NOTHING}.`;
};

/**
 * The size of a task's journal: the file's, where the store says where it keeps it (`located`), else its entries' as JSON lines.
 * @param ops the engine's store.
 */
export const journalBytesOf = (ops: StoreOps) => (taskId: string, events: readonly Event[]) => {
  const file = 'located' in ops ? ops.located?.journal(taskId) : undefined;
  if (file && fs.existsSync(file)) return fs.statSync(file).size;
  return events.reduce((n, e) => n + Buffer.byteLength(JSON.stringify(e)) + 1, 0);
};

/** A task's count in `counts`, 0 where it has none. */
const countOf = (counts: Readonly<Record<string, number>> | undefined, taskId: string) => (counts && own(counts, taskId)) ?? 0;

/**
 * Each task of `ids`' lines in the feed, read once, for a `forget` that removes nothing (`dry`) or one that removes them: off the
 * store's own count (`feedLines`) when it removes nothing, and `undefined` when it removes them, for the store's `forget` answers
 * them (`linesByTask`) off the one read it makes; off the whole feed, read and decoded, from a store with no count of its own.
 */
const feedCountsOf = (go: Go, ids: readonly string[], dry: boolean) =>
  Effect.gen(function* () {
    const counted = yield* go(Effect.map(Journal, (j) => j.feedLines));
    if (counted) return dry ? yield* go(counted(ids.map(TaskId.read))) : undefined;
    const { entries } = yield* go(Effect.flatMap(Journal, (j) => j.feed(0)));
    return Object.fromEntries(ids.map((id) => [id, entries.filter((e) => e.taskId === id).length]));
  });

/**
 * The sessions of a task with `records`, what became of their records, said on each: one said under the name of an attempt the task never
 * made, which would have continued its session, has an entry of its own. A record in `gone`, those of every task asked that go or would, is
 * taken out of what is left, whichever session names it.
 */
const withRecords = (
  sessions: ForgetReport['tasks'][number]['sessions'],
  records: RecordsReport['tasks'][number]['sessions'],
  gone: ReadonlySet<string>,
) => {
  const unnamed = records.filter((r) => !sessions.some((s) => s.name === r.name)).map((r) => r.name);
  return [...sessions, ...[...new Set(unnamed)].map((name) => ({ name, files: [], left: [] }))].map((s) => {
    const of = records.filter((r) => r.name === s.name).map(({ name: _, ...rest }) => rest);
    return { ...s, left: s.left.filter((at) => !gone.has(at)), records: of };
  });
};

/**
 * `forget` over `go`, the engine's store and runners, `runners` by harness, and `harnessOf`, the harness that answers for a task.
 * Refuses, every id asked before anything is touched, each in words that end "nothing was forgotten": an argument it does not
 * take; a store with no `forget`; an id the store does not list; a journal that cannot be read; a task not settled; a task filed on
 * a harness this engine does not have; and a session its harness still lists, or could not be read for. Without `yes` it counts;
 * with it, it removes each session's files through its harness (`RunnerOps.forget`), then the journals and the feed's lines in one
 * call to the store, the journal last, so a forget cut short is finished by the next. With `records`, the sessions' records are
 * removed before either, as `removeRecords` removes them, or without `yes` counted beside the rest.
 * @param go Runs an effect with the engine's store and runners provided.
 * @param runners The engine's harnesses, each by its name.
 * @param harnessOf The harness that answers for a task in a given state.
 * @param bytesOf The size of a task's journal in bytes, from its id and its events (`journalBytesOf`).
 * @param recordsOf Removes the records of the sessions of tasks the guards let through, or without its `yes` counts them
 *   (`recordsRemoved`).
 */
export const forgetVerbOf = (
  go: Go,
  runners: Record<string, SeamOps>,
  harnessOf: (state: State) => Harnessed,
  bytesOf: (taskId: string, events: readonly Event[]) => number,
  recordsOf: (held: readonly Held[], yes: boolean) => Effect.Effect<RecordsReport['tasks'], JournalError | RunnerError>,
) => {
  const settled = settledTasksOf(go, runners, harnessOf, {
    refuse,
    nothing: NOTHING,
    doing: 'forgetting it',
    then: 'forget it',
    loses: 'its journal',
  });
  const sessionsOf = (held: Held, dry: boolean) =>
    Effect.forEach(held.state.attempts, (a) => {
      const name = nameFor(held.taskId, a.n);
      const harnessFolder = held.state.config?.harnessFolder;
      const forget = held.runner.forget;
      if (!forget)
        return Effect.succeed({ name, files: [], left: [`whatever the \`${held.harness}\` harness keeps of ${name}: it has no forget`] });
      const session = { name, ...(a.nativeId ? { nativeId: a.nativeId } : {}), ...(harnessFolder === undefined ? {} : { harnessFolder }) };
      return go(forget(session, { dry })).pipe(Effect.map((f) => ({ name, ...f })));
    });

  return Effect.fn('Engine.forget')(function* (taskIds: readonly string[], options?: { yes?: boolean; records?: boolean }) {
    const refused = argumentRefusal([...arguments]);
    if (refused) return yield* refuse('BadArgument', refused);
    const forgetStore = yield* go(Effect.map(Journal, (j) => j.forget));
    if (!forgetStore) return yield* refuse('Unsupported', `this store keeps no way to forget a task: ${NOTHING}.`);
    const ids = [...new Set(taskIds)];
    const held = yield* settled(ids);
    const dry = options?.yes !== true;
    const before = yield* feedCountsOf(go, ids, dry);
    const sizes = held.map((h) => bytesOf(h.taskId, h.events));
    const records = options?.records === true ? yield* recordsOf(held, !dry) : undefined;
    const gone = new Set((records ?? []).flatMap((t) => t.sessions.flatMap((s) => s.removed)));
    const tasks: ForgetReport['tasks'] = [];
    for (const [i, h] of held.entries()) {
      const kept = yield* sessionsOf(h, dry);
      const sessions = records ? withRecords(kept, records[i]?.sessions ?? [], gone) : kept;
      tasks.push({ taskId: h.taskId, journalBytes: sizes[i] ?? 0, feedLines: countOf(before, h.taskId), sessions });
    }
    if (dry) return { forgotten: false, tasks } satisfies ForgetReport;
    const feed = yield* go(forgetStore(ids.map(TaskId.read)));
    const counts = before ?? feed?.linesByTask;
    return {
      forgotten: true,
      tasks: tasks.map((t) => ({ ...t, feedLines: countOf(counts, t.taskId) })),
      ...(feed ? { feed: { linesForgotten: feed.linesForgotten, bytesForgotten: feed.bytesForgotten } } : {}),
    } satisfies ForgetReport;
  });
};

/** What `forget` fails with besides its refusal: the store's error, or a harness's that could not remove a session's files. */
export type ForgetFailure = ForgetRefused | JournalError | RunnerError;
