/**
 * The engine's `kept` verb, and what refuses it: what the store and the harnesses keep on the disk for the sessions the engine
 * ran, in bytes, by task. It removes nothing.
 */
import { REFUSAL_REASONS } from '../core/refusal-reasons.ts';
import type { Harnessed } from './harnessed.ts';
import { Effect, Schema } from 'effect';
import { nameFor, own, type State } from '../core/index.ts';
import { diskBytesOf, journalsKept, type Journal, type JournalKept, type JournalsRead, type StoreOps } from '../core/engine/index.ts';
import type { Runner, SessionAsked, SessionKept } from '../harness/index.ts';
import type { RecordPlace } from '../../contracts/record-fate.contract.ts';
import { namesById, sessionsOfJournal, type HarnessNamed } from './journal-sessions.ts';
import { recordsRemoved, recordVerbsOf } from './records.ts';
import type { SeamOps } from '../a2a/index.ts';
import { forgetVerbOf, journalBytesOf } from './forget.ts';
import { compactVerbOf } from './compact.ts';

/** Why `kept` measured nothing: an argument, where it takes none. */
export class KeptRefused extends Schema.TaggedError<KeptRefused>()('KeptRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * What the records of one session take in one kind of folder (`place`): its id, the name of the attempt it is said on, and their bytes,
 * 0 with `countedIn` the earlier task that names the session and counted them.
 */
export type SessionSize = { name: string; sessionId: string; place: RecordPlace; bytes: number; countedIn?: string };

/**
 * What is kept on the disk for each task the store lists, in the store's order, in bytes as the file system counts them
 * (`lstat().blocks * 512`): `harness`, the harness the task was filed on, absent where its journal names none; `journal`, its
 * journal's file; `bodies`, the bodies it is the first task to name; `output`, its sessions' streams the runtime keeps whole, and
 * `files`, the rest its harness keeps of its sessions, both of which `forget` would remove; and `records`, the harness's own records
 * of each session its journal names by id, run or continued, which `forget` leaves unless told otherwise, absent where the harness keeps
 * none or none was found; an attempt still at work has no id on its journal yet, so its record is counted only once it has ended or its
 * task settled. `sessions`, there where `records` is, says that total by session and by whose folder the records are in (`SessionSize`).
 * A path is counted once, for the first task that names it, and a record in a session's own folder as a record. `unread` says, in words,
 * what could not be measured of the task, and is absent when all was.
 */
export type KeptReport = {
  tasks: {
    taskId: string;
    harness?: string;
    journal: number;
    bodies: number;
    output: number;
    files: number;
    records?: number;
    sessions?: SessionSize[];
    unread?: string[];
  }[];
};

/** A harness's answer for its sessions, or why it gave none. */
type Asked = { kept: Record<string, SessionKept> } | { why: string };

/** The sessions of `tasks` by the harness that answers for each (`harnessNamed`), as its journal names them (`sessionsOfJournal`). */
const sessionsByHarness = (tasks: readonly JournalKept[], harnessNamed: HarnessNamed) => {
  const by = new Map<string, SessionAsked[]>();
  for (const task of tasks) {
    const harness = harnessNamed(task.harness);
    if (harness === undefined) continue;
    const sessions = by.get(harness) ?? [];
    sessions.push(...sessionsOfJournal(task));
    by.set(harness, sessions);
  }
  return by;
};

/** The bytes of `paths` on the disk, each counted once across the ask (`seen`), and what did not read, put into `unread`. */
const bytesOf = (paths: readonly string[], seen: Set<string>, unread: string[]) => {
  let bytes = 0;
  for (const file of paths) {
    try {
      bytes += diskBytesOf(file, seen) ?? 0;
    } catch (cause) {
      unread.push(`${file}: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  return bytes;
};

/** What an ask has counted: every path (`seen`), and the task each record was counted in (`firsts`). */
type Counted = { seen: Set<string>; firsts: Map<string, string> };

/** The size of the records among `kept`, what a harness answered for `task`'s sessions, by session and place, in the order found. */
const recordSizes = (task: JournalKept, kept: readonly SessionKept[], { seen, firsts }: Counted, unread: string[]) => {
  const names = namesById(task);
  const by = new Map<string, SessionSize>();
  for (const { sessionId, place, path } of kept.flatMap((s) => s.records)) {
    const size = by.get(`${sessionId} ${place}`) ?? { name: names.get(sessionId) ?? nameFor(task.taskId, 1), sessionId, place, bytes: 0 };
    const first = firsts.get(path) ?? task.taskId;
    firsts.set(path, first);
    size.bytes += bytesOf([path], seen, unread);
    by.set(`${sessionId} ${place}`, first === task.taskId ? size : { ...size, countedIn: first });
  }
  return [...by.values()];
};

/**
 * What is kept of `task`, measured: its journal's and bodies' bytes as the store gave them, and the paths its harness answered for
 * its sessions (`asked`), each counted once across the ask, a record before the files that may hold it. `asked` is the harness's answer,
 * why it gave none, or, as a string, the name of a harness this engine does not have; what could not be measured is said on `unread`.
 */
const taskKept = (task: JournalKept, asked: Asked | string | undefined, { seen, firsts }: Counted) => {
  const unread = task.unread === undefined ? [] : [task.unread];
  const ran = task.attempts.length > 0;
  if (typeof asked === 'string' && ran)
    unread.push(`task ${task.taskId} ran on the ${asked} harness, which this engine does not have: its sessions' files are not counted`);
  if (typeof asked === 'object' && 'why' in asked && ran) unread.push(asked.why);
  const answered = typeof asked === 'object' && 'kept' in asked ? asked.kept : {};
  const sessions = sessionsOfJournal(task).flatMap(({ name }) => {
    const kept = own(answered, name);
    return kept === undefined ? [] : [kept];
  });
  const records = recordSizes(task, sessions, { seen, firsts }, unread);
  const output = bytesOf(
    sessions.flatMap((s) => s.output ?? []),
    seen,
    unread,
  );
  const files = bytesOf(
    sessions.flatMap((s) => s.files),
    seen,
    unread,
  );
  return {
    taskId: task.taskId,
    ...(task.harness === undefined ? {} : { harness: task.harness }),
    journal: task.journal,
    bodies: task.bodies,
    output,
    files,
    ...(records.length ? { records: records.reduce((n, r) => n + r.bytes, 0), sessions: records } : {}),
    ...(unread.length ? { unread } : {}),
  };
};

/**
 * `kept` over the engine's store `store`, its runners by harness, and `harnessNamed`, the harness that answers for a task filed
 * on one, `undefined` for a harness this engine does not have. Refuses any argument. Reads each journal as the store holds it,
 * so no body is read, and again only where its stamp moved since this engine last asked (`JournalOps.stamps`); asks each harness
 * once, with every session of its tasks (`RunnerOps.kept`); a harness without the verb is not asked, and one whose ask fails, or that
 * this engine does not have, is said on each of its tasks' `unread`. Yields between
 * tasks.
 */
const keptVerbOf = (store: StoreOps, runners: Record<string, SeamOps>, harnessNamed: HarnessNamed, known: JournalsRead) => {
  const ask = (harness: string, sessions: readonly SessionAsked[]) => {
    const kept = own(runners, harness)?.kept;
    if (!kept || !sessions.length) return Effect.succeed<Asked>({ kept: {} });
    return kept(sessions).pipe(
      Effect.map((answer) => ({ kept: answer })),
      Effect.catchCause((cause) =>
        Effect.succeed<Asked>({ why: `the \`${harness}\` harness did not say what it keeps: ${String(cause)}` }),
      ),
    );
  };

  return Effect.fn('Engine.kept')(function* () {
    if (arguments.length > 0) {
      return yield* Effect.fail(
        new KeptRefused({
          reason: 'BadArgument',
          message: `takes nothing, and measures every task the store lists; it was handed ${[...arguments].map((a) => JSON.stringify(a)).join(', ')}: nothing was measured.`,
        }),
      );
    }
    const journals = yield* journalsKept(store, known);
    const answers = new Map<string, Asked>();
    for (const [harness, sessions] of sessionsByHarness(journals, harnessNamed)) answers.set(harness, yield* ask(harness, sessions));
    const counted: Counted = { seen: new Set(), firsts: new Map() };
    const tasks: KeptReport['tasks'] = [];
    for (const task of journals) {
      const harness = harnessNamed(task.harness);
      tasks.push(taskKept(task, harness === undefined ? `\`${task.harness}\`` : answers.get(harness), counted));
      yield* Effect.yieldNow;
    }
    return { tasks };
  });
};

/**
 * The engine's verbs over what a task keeps, `forget` (`forgetVerbOf`), `kept` (`keptVerbOf`), `compact` (`compactVerbOf`),
 * `removeRecords` and `strayRecords` (`recordVerbsOf`), their journals' readings kept once between them,
 * over `go`, the engine's store and runners, its store as a plain value, `runners` by harness, `harnessOf`, the harness that answers
 * for a task, and `fallback`, the one that takes a task that names none: `kept` asks only a harness this engine has.
 * @param go Runs an effect with the engine's store and runners provided.
 * @param store The engine's store, as a plain value.
 * @param runners The engine's harnesses, each by its name.
 * @param harnessOf The harness that answers for a task in a given state.
 * @param fallback The harness that takes a task that names none.
 */
export const keepingVerbsOf = (
  go: <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.Effect<A, E>,
  store: StoreOps,
  runners: Record<string, SeamOps>,
  harnessOf: (state: State) => Harnessed,
  fallback: string,
) => {
  const known: JournalsRead = new Map();
  const harnessNamed: HarnessNamed = (harness = fallback) => (Object.hasOwn(runners, harness) ? harness : undefined);
  const over = { go, store, runners, harnessNamed, known };
  return {
    forget: forgetVerbOf(go, runners, harnessOf, journalBytesOf(store), (held, yes) => recordsRemoved(over, held, yes)),
    compact: compactVerbOf(runners),
    kept: keptVerbOf(store, runners, harnessNamed, known),
    ...recordVerbsOf(over, harnessOf),
  };
};
