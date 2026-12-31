/**
 * The engine's two verbs over its harnesses' own records of their sessions, and what refuses them: `removeRecords`, of the sessions
 * settled tasks ran and continued, and `strayRecords`, of the sessions no task of the store names. Neither removes a record outside the
 * folders a caller handed and the runtime's own (`recordPlace`), nor one a kept task still names (`recordFate`).
 */
import path from 'node:path';
import { Effect, Schema } from 'effect';
import type { RecordFate, RecordLeft } from '../../contracts/record-fate.contract.ts';
import {
  diskBytesOf,
  Journal,
  journalsKept,
  type JournalError,
  type JournalKept,
  type JournalsRead,
  type StoreOps,
} from '../core/engine/index.ts';
import { nameFor, own, type State } from '../core/index.ts';
import { TaskId } from '../core/model.ts';
import { REFUSAL_REASONS, type RefusalReason } from '../core/refusal-reasons.ts';
import type { SeamOps } from '../a2a/index.ts';
import type { RecordsIn, RunnerError, SessionRecord } from '../harness/index.ts';
import type { Harnessed } from './harnessed.ts';
import { namesById, sessionsOfJournal, type HarnessNamed } from './journal-sessions.ts';
import { recordFate } from './record-fate.ts';
import { settledTasksOf, type Go, type Held } from './settled.ts';

/** Why `removeRecords` or `strayRecords` removed nothing: an argument it does not take, or a task, by `taskId`, not settled and let go. */
export class RecordsRefused extends Schema.TaggedError<RecordsRefused>()('RecordsRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  taskId: Schema.optional(Schema.String),
  message: Schema.String,
}) {}

/** A record left: where it is, why, and the kept tasks that name its session where that is why. */
type LeftRecord = { path: string; reason: RecordLeft; tasks?: string[] };

/**
 * What became of the records of the session `sessionId`, or without `yes` would: `removed`, the paths that went, `bytes`, what those took
 * on the disk, and `left`, those that stay.
 */
export type SessionRecords = { sessionId: string; bytes: number; removed: string[]; left: LeftRecord[] };

/**
 * What `removeRecords` removed, or without `yes` would: each task asked, with each session it ran or continued that has a record,
 * by the name of the attempt it is said on, a session two of the tasks name on the first alone; and on the task's own `left`, where its
 * harness has no way to remove a record, what that harness keeps: each record it names by its path, or else in words.
 */
export type RecordsReport = {
  removed: boolean;
  tasks: { taskId: string; sessions: ({ name: string } & SessionRecords)[]; left: string[] }[];
};

/**
 * The records no kept task of the store names, by harness, session and the folder they were found in, with when one was last written; and
 * on `left`, each folder asked that is the machine user's own, which is not looked in, and each such record of a harness that has no way
 * to remove one.
 */
export type StrayReport = {
  removed: boolean;
  records: ({ harness: string; folder: string; writtenAt: string } & SessionRecords)[];
  left: string[];
};

const NOTHING = 'nothing was removed';

const refuse = (reason: RefusalReason, message: string, taskId?: string) =>
  Effect.fail(new RecordsRefused({ reason, message, ...(taskId === undefined ? {} : { taskId }) }));

/** Whether `given` is a list of strings, each one `takes` takes. */
const listOf = (given: unknown, takes: (each: string) => boolean) =>
  Array.isArray(given) && given.every((each) => typeof each === 'string' && takes(each));

/** Whether `options` is absent or an object of `keys` alone, its `yes` absent or a boolean. */
const optionsTaken = (options: unknown, keys: readonly string[]) => {
  if (options === undefined) return true;
  if (typeof options !== 'object' || options === null || !Object.keys(options).every((key) => keys.includes(key))) return false;
  const { yes } = options as { yes?: unknown };
  return yes === undefined || typeof yes === 'boolean';
};

const handedWords = (args: readonly unknown[]) => `it was handed ${args.map((a) => JSON.stringify(a)).join(', ')}: ${NOTHING}.`;

/** `value` put after what `map` holds under `key`. */
const addedTo = <V>(map: Map<string, V[]>, key: string, value: V) => map.set(key, [...(map.get(key) ?? []), value]);

/** The kept tasks that name each session: none for a task that let its records go, nor for one of `going`. */
const namersOf = (journals: readonly JournalKept[], going: ReadonlySet<string>) => {
  const namers = new Map<string, string[]>();
  for (const task of journals) {
    if (task.letGo || going.has(task.taskId)) continue;
    for (const id of namesById(task).keys()) addedTo(namers, id, task.taskId);
  }
  return namers;
};

/** Whether a journal but those of `going` was not read whole, so may name a session nobody is seen to name. */
const anyUnread = (journals: readonly JournalKept[], going: ReadonlySet<string>) =>
  journals.some((task) => !going.has(task.taskId) && (task.unread !== undefined || task.doubt === true));

/** The records found with what becomes of each, and the bytes of those that go, measured while they are there. */
type Fated = { record: SessionRecord; fate: RecordFate; bytes: number };

/** Each of `found`, with its fate as `namers` and `unsure` say. */
const fatedOf = (found: readonly SessionRecord[], namers: ReadonlyMap<string, string[]>, unsure: (sessionId: string) => boolean) =>
  found.map((record) => {
    const fate = recordFate(record.place, namers.has(record.sessionId), unsure(record.sessionId));
    return { record, fate, bytes: fate === 'Remove' ? (diskBytesOf(record.path) ?? 0) : 0 } satisfies Fated;
  });

/** What `fated`, one session's records, comes to in a report. */
const reported = (sessionId: string, fated: readonly Fated[], namers: ReadonlyMap<string, string[]>) =>
  ({
    sessionId,
    bytes: fated.reduce((n, f) => n + f.bytes, 0),
    removed: fated.filter((f) => f.fate === 'Remove').map((f) => f.record.path),
    left: fated.flatMap(({ record, fate }) =>
      fate === 'Remove'
        ? []
        : [{ path: record.path, reason: fate, ...(fate === 'Named' ? { tasks: namers.get(record.sessionId) ?? [] } : {}) }],
    ),
  }) satisfies SessionRecords;

/**
 * `fated` with those to remove removed by `remove`, which finds and judges each again: one it left for its place is said left for it, and
 * one gone before it came is no longer said.
 */
const removedBy = Effect.fnUntraced(function* (
  fated: readonly Fated[],
  remove: (ids: string[]) => Effect.Effect<{ removed: SessionRecord[]; left: SessionRecord[] }, RunnerError>,
) {
  const ids = [...new Set(fated.filter((f) => f.fate === 'Remove').map((f) => f.record.sessionId))];
  if (!ids.length) return fated;
  const { removed, left } = yield* remove(ids);
  const gone = new Set(removed.map((r) => r.path));
  const stays = new Map(left.map((r) => [r.path, r]));
  return fated.flatMap((f) => {
    const record = stays.get(f.record.path);
    if (f.fate !== 'Remove' || gone.has(f.record.path)) return [f];
    return record && record.place !== 'Handed' ? [{ record, fate: record.place, bytes: 0 } satisfies Fated] : [];
  });
});

/** What the two verbs, and `forget` with `records`, read the engine by. */
type Over = { go: Go; store: StoreOps; runners: Record<string, SeamOps>; harnessNamed: HarnessNamed; known: JournalsRead };

/** What the harness of `held` leaves of its sessions, in words, where it has no `removeRecords`: its own `forget` says it, dry. */
const wordsLeft = (go: Go, { taskId, state, runner, harness }: Held) => {
  const { forget, removeRecords } = runner;
  if (removeRecords) return Effect.succeed<string[]>([]);
  const names = state.attempts.map((a) => ({ name: nameFor(taskId, a.n), ...(a.nativeId ? { nativeId: a.nativeId } : {}) }));
  if (!forget)
    return Effect.succeed(names.map(({ name }) => `whatever the \`${harness}\` harness keeps of ${name}: it has no removeRecords`));
  return Effect.map(
    Effect.forEach(names, (session) => go(forget(session, { dry: true }))),
    (answers) => answers.flatMap((a) => a.left),
  );
};

/**
 * What became of the records `runner` keeps of the sessions `ids`, looked for wherever `sessions` left one, each judged by `judge` and
 * removed with `yes`; or, of a harness with no `removeRecords`, those records, which all stay (`stays`).
 */
const endedOf = Effect.fnUntraced(function* (
  go: Go,
  { kept, removeRecords }: SeamOps,
  asked: { ids: ReadonlySet<string>; sessions: ReturnType<typeof sessionsOfJournal>; yes: boolean },
  judge: (found: readonly SessionRecord[]) => readonly Fated[],
) {
  const { ids, sessions, yes } = asked;
  const answered = kept ? Object.values(yield* go(kept(sessions))).flatMap((k) => k.records) : [];
  const found = [...new Map(answered.filter((r) => ids.has(r.sessionId)).map((r) => [r.path, r])).values()];
  if (!removeRecords) return { fated: [], stays: found };
  const fated = judge(found);
  const ended = yes ? yield* removedBy(fated, (gone) => go(removeRecords({ ids: gone, sessions, folders: [] }))) : fated;
  return { fated: ended, stays: [] };
});

/**
 * The records of the sessions of `held`, settled tasks every guard let through, removed, or without `yes` told. With it, each task first
 * says on its journal that its records may go, so one cut short is finished by the next call, and of two tasks that share a session the
 * last to say so takes the record. A record is looked for wherever a task that names its session left one.
 * @param over What the engine is read by.
 * @param held The tasks asked.
 * @param yes Whether to remove them.
 */
export const recordsRemoved = Effect.fnUntraced(function* (over: Over, held: readonly Held[], yes: boolean) {
  const { go, store, runners, harnessNamed, known } = over;
  const asked = new Set(held.map((h) => h.taskId));
  if (yes)
    for (const { taskId, state } of held)
      if (state.recordsLetGoAt === undefined)
        yield* go(Effect.flatMap(Journal, (j) => j.append(TaskId.read(taskId), { kind: 'records-let-go', at: new Date().toISOString() })));
  const journals = yield* journalsKept(store, known);
  const [namers, unsure] = [namersOf(journals, asked), anyUnread(journals, asked)];
  const byTask = new Map(journals.map((j) => [j.taskId, namesById(j)]));
  const fates = new Map<string, Fated[]>();
  const stuck = new Map<string, string[]>();
  for (const harness of new Set(held.map((h) => h.harness))) {
    const runner = own(runners, harness);
    const ids = new Set(held.filter((h) => h.harness === harness).flatMap((h) => [...(byTask.get(h.taskId)?.keys() ?? [])]));
    if (!runner || !ids.size) continue;
    const near = journals.filter(
      (j) => harnessNamed(j.harness) === harness && [...(byTask.get(j.taskId)?.keys() ?? [])].some((id) => ids.has(id)),
    );
    const { fated, stays } = yield* endedOf(go, runner, { ids, sessions: near.flatMap((j) => sessionsOfJournal(j)), yes }, (found) =>
      fatedOf(found, namers, () => unsure),
    );
    for (const f of fated) addedTo(fates, f.record.sessionId, f);
    for (const r of stays) addedTo(stuck, r.sessionId, r.path);
  }
  const said = new Set<string>();
  const tasks: RecordsReport['tasks'] = [];
  for (const h of held) {
    const named = [...(byTask.get(h.taskId) ?? [])];
    const sessions = named.flatMap(([id, name]) => {
      const fated = said.has(id) ? undefined : fates.get(id);
      said.add(id);
      return fated ? [{ name, ...reported(id, fated, namers) }] : [];
    });
    const words = yield* wordsLeft(go, h);
    tasks.push({ taskId: h.taskId, sessions, left: [...new Set([...words, ...named.flatMap(([id]) => stuck.get(id) ?? [])])] });
  }
  return tasks;
});

/** `removeRecords` over `over`, its tasks guarded as `forget`'s are. */
const removeRecordsVerbOf = (over: Over, harnessOf: (state: State) => Harnessed) => {
  const settled = settledTasksOf(over.go, over.runners, harnessOf, {
    refuse,
    nothing: NOTHING,
    doing: "removing its sessions' records",
    then: 'remove them',
    loses: 'them',
  });
  return Effect.fn('Engine.removeRecords')(function* (taskIds: readonly string[], options?: { yes?: boolean }) {
    const args = [...arguments];
    if (args.length > 2 || !listOf(taskIds, (id) => id !== '') || !taskIds.length || !optionsTaken(options, ['yes']))
      return yield* refuse(
        'BadArgument',
        `takes the ids of settled tasks, a list of one or more strings, and \`{ yes: true }\` to remove their sessions' records, or nothing more to count what would go; ${handedWords(args)}`,
      );
    const yes = options?.yes === true;
    const held = yield* settled(taskIds);
    return { removed: yes, tasks: yield* recordsRemoved(over, held, yes) } satisfies RecordsReport;
  });
};

/** How far a file's time may stand behind the clock a start is journalled by: file systems keep a coarser one. */
const FILE_CLOCK_MS = 1_000;

/**
 * The strays among `listed`, one harness's records under the folders asked, removed with `yes`; `only` narrows them to those sessions. Of a
 * harness with no `removeRecords`, those that would go are on `left`, by their paths.
 */
const straysOf = Effect.fnUntraced(function* (
  over: Over,
  harness: string,
  listed: RecordsIn,
  asked: { folders: readonly string[]; only: ReadonlySet<string> | undefined; yes: boolean },
) {
  const { go, store, runners, known } = over;
  const journals = yield* journalsKept(store, known);
  const namers = namersOf(journals, new Set());
  const unread = anyUnread(journals, new Set());
  const opened = journals.flatMap((j) => (j.openSince === undefined ? [] : [Date.parse(j.openSince) - FILE_CLOCK_MS]));
  const records = listed.records.filter((r) => (asked.only ? asked.only.has(r.sessionId) : !namers.has(r.sessionId)));
  const writtenAt = new Map<string, number>();
  for (const r of records) writtenAt.set(r.sessionId, Math.max(writtenAt.get(r.sessionId) ?? 0, r.writtenAt));
  const unsure = (id: string) => unread || opened.some((since) => (writtenAt.get(id) ?? 0) >= since);
  const removeRecords = own(runners, harness)?.removeRecords;
  const fated = fatedOf(records, namers, unsure);
  const able = removeRecords ? fated : fated.filter((f) => f.fate !== 'Remove');
  const left = removeRecords ? [] : fated.filter((f) => f.fate === 'Remove').map((f) => f.record.path);
  const ended =
    asked.yes && removeRecords ? yield* removedBy(able, (ids) => go(removeRecords({ ids, sessions: [], folders: asked.folders }))) : able;
  const folderOf = new Map(records.map((r) => [r.path, r.folder]));
  const groups = new Map<string, { folder: string; sessionId: string; fated: Fated[] }>();
  for (const f of ended) {
    const [folder, sessionId] = [folderOf.get(f.record.path) ?? path.dirname(f.record.path), f.record.sessionId];
    const group = groups.get(`${sessionId} ${folder}`) ?? { folder, sessionId, fated: [] };
    group.fated.push(f);
    groups.set(`${sessionId} ${folder}`, group);
  }
  const strays = [...groups.values()].map((g) => ({
    harness,
    folder: g.folder,
    writtenAt: new Date(writtenAt.get(g.sessionId) ?? 0).toISOString(),
    ...reported(g.sessionId, g.fated, namers),
  }));
  return { records: strays, left };
});

/**
 * Why an ask of `strayRecords` is refused before anything is looked at, or undefined where it is taken: the engine's and the stand-in's.
 * @param args What it was handed.
 */
export const strayAskRefusal = (args: readonly unknown[]) => {
  const [folders, options] = args;
  const sessions = (options as { sessions?: unknown } | undefined)?.sessions;
  const taken = optionsTaken(options, ['sessions', 'yes']) && (sessions === undefined || listOf(sessions, (id) => id !== ''));
  if (args.length <= 2 && listOf(folders, path.isAbsolute) && taken) return undefined;
  return new RecordsRefused({
    reason: 'BadArgument',
    message: `takes the harness folders to look in, a list of absolute paths, empty for the runtime's own alone, and \`{ sessions }\`, the ids to keep to, and \`{ yes: true }\` to remove what no task names; ${handedWords(args)}`,
  });
};

/**
 * `strayRecords` over `over`: each harness that lists its records by folder asked for those under `folders` and the runtime's own, and the
 * journals read after, so a session started between the two is in doubt and never a stray.
 */
const strayRecordsVerbOf = (over: Over) =>
  Effect.fn('Engine.strayRecords')(function* (folders: readonly string[], options?: { sessions?: readonly string[]; yes?: boolean }) {
    const refused = strayAskRefusal([...arguments]);
    if (refused) return yield* refused;
    const sessions = options?.sessions;
    const report: StrayReport = { removed: options?.yes === true, records: [], left: [] };
    const asked = { folders, only: sessions === undefined ? undefined : new Set(sessions), yes: report.removed };
    for (const [harness, runner] of Object.entries(over.runners)) {
      if (!runner.recordsIn) continue;
      const listed = yield* over.go(runner.recordsIn(folders));
      const { records, left } = yield* straysOf(over, harness, listed, asked);
      report.records.push(...records);
      report.left.push(...[...listed.left, ...left].filter((at) => !report.left.includes(at)));
    }
    return report;
  });

/**
 * `removeRecords` and `strayRecords` over the engine's store and runners.
 * @param over What the engine is read by.
 * @param harnessOf The harness that answers for a task in a given state.
 */
export const recordVerbsOf = (over: Over, harnessOf: (state: State) => Harnessed) => ({
  removeRecords: removeRecordsVerbOf(over, harnessOf),
  strayRecords: strayRecordsVerbOf(over),
});

/** What the two verbs fail with: their refusal, the store's error, or a harness's that could not list or remove a record. */
export type RecordsFailure = RecordsRefused | JournalError | RunnerError;
