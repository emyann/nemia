/**
 * The engine's stand-in, `testEngine()`: the `Engine` service kept by hand in a layer (`layer`), with no journal, no harness and no pass,
 * for a test of a layer above the runtime. A test settles a task itself (`settle`), leaving with its end the text its session printed
 * (`printed`), which `output` and `outputPage` then answer stream by stream, and reads back what the engine was asked: each task
 * (`tasks`), every filing by id (`filings`) and by what it was filed with (`specs`), each stop taken (`stopped`), each word said
 * (`said`), each interrupt asked (`interrupts`), each drain and sessions' drain put or lifted (`drains`, `sessionDrains`) and each
 * `forget` call by call (`forgets`); `refuseSay(n)` refuses the next `n` says as the runtime refuses a session not running; `keeps(id,
 * sizes)` plants what `kept` answers of a task, and `failKept(n)` fails the next `n` as a store that does not list fails one;
 * `plantTranscript(id, n, events)` plants what `transcript` reads of an attempt, `plantWait(id, wait)` why a queued task waits to be
 * admitted, and `restart(id)` starts a task's next; `plantMcpState(name, state)` plants the state a server reads as, `failMcpState(why)`
 * makes the next read a look that failed, and `mcpReads` counts the reads asked, which is how a test proves a pass read a record's states
 * once rather than once per task.
 *
 * It keeps `file`, `view`, `list`, `unfinished`, `stop`, `logs`, `feed`, `output`, `outputPage`, `inUse`, `say`, `interrupt`, `answer`,
 * `transcript`, `forget`, `kept`, `mcpState`, the four sign-in verbs (`signIns`, `signOuts`, `callbacks` and `settleSignIn` read and move
 * them), the four account sign-in verbs (`accountSignIns`, `accountCodes`) and `io`, each answering what the real engine answers over a
 * harness that costs nothing: `test/engine-walks.ts` holds the walks both run, and `APART` there what this one cannot say. Every other
 * verb dies naming itself. Reached from another package through `agent-runtime/testing` alone, and by no file of a `src`.
 */
import type { RefusalReason } from '../core/refusal-reasons.ts';
import { Effect, Layer } from 'effect';
import { attemptRefusal } from './attempt-asked.ts';
import { type Attempt, type Input, type Said, type SessionAsk, type TaskPhase } from '../core/index.ts';
import type { HarnessDeclared } from '../harness/declaration.ts';
import type { AdmissionWait } from '../core/admission.ts';
import {
  answerRefusalOf,
  AT_WORK_IN,
  ATTEMPT_ENDED_IN,
  fold,
  InputRefused,
  SETTLED_IN,
  StopRefused,
  turnOf,
  UNSTARTED_IN,
  unknownTask,
  type TaskView,
} from '../core/engine/index.ts';
import {
  cursorOf,
  drainChecked,
  drainSessionsChecked,
  Engine,
  isTranscriptCursor,
  ListRefused,
  listRefusalOf,
  TranscriptRefused,
  type EngineShape,
} from './engine.ts';
import { declaredVerbsOf, TEST_HARNESS, testHarnesses, testHarnessesOf, unkeptVerbs, type TestHarnesses } from './test-verbs.ts';

/** One event of a session's transcript, as `transcript` answers it. */
type TranscriptEvent = Effect.Success<ReturnType<EngineShape['transcript']>>['events'][number];
import { ForgetRefused } from './forget.ts';
import type { TaskSpec } from './options.ts';
import type { McpSignInStarted, McpSignInState } from './mcp-sign-in.ts';
import { RecordsRefused } from './records.ts';
import { keptVerbOf, recordsGone, strayRecordsVerbOf, type TestKeeps, type TestStray } from './test-kept.ts';
import { mcpHeld, type TestMcpState } from './test-mcp-state.ts';
import { accountSignInHeld, signInHeld } from './test-sign-in.ts';

export type { TestKeeps, TestStray } from './test-kept.ts';
export type { Printed } from './test-output.ts';
export type { TestMcpState } from './test-mcp-state.ts';
import type { SessionInUse } from '../harness/cgroup.ts';
import type { WallRead } from '../harness/wall-backend.ts';
import { outputVerbsOf, type Printed } from './test-output.ts';
import { SayRefused, type SayOptions } from './say.ts';
import { InterruptRefused, notInterruptible } from './interrupt.ts';
import { AnswerRefused, noCallHeld, type Answering } from './answer.ts';
import { answerOptionsRefusalOf } from './answer-options.ts';

/** One answer asked of the stand-in: the task, the ask by its id, and each question's answer by the question's own text. */
type TestAnswer = { taskId: string; id: string; answers: Record<string, string> };

/** A task as it was filed: its spec, under the id it was filed with or given. */
export type TestFiling = TaskSpec & { readonly id: string };

/**
 * What `settle` lays over a task's attempt, field for field, and, kept beside it, the text its session printed and what its session at
 * work holds of the machine (`inUse`).
 */
export type TestEnd = Partial<Attempt> & { readonly printed?: Printed; readonly inUse?: SessionInUse };

/**
 * A task the stand-in holds: what it was filed with and when, the phase `settle` left it in, whether a stop was asked, what was said to
 * it, its attempt in flight or last, `null` until it starts, those before it (`earlier`, by `restart`), the transcript planted for each
 * attempt by its `n`, and the text each attempt's session printed, by its `n` too.
 */
export type TestTask = {
  spec: TestFiling;
  phase: TaskPhase;
  filedAt: string;
  stopRequested: boolean;
  said: Said[];
  /** The answers a person gave it while it waited (`answer`), in order: each begins the turn after the one it answered. */
  inputs: Input[];
  attempt: Attempt | null;
  earlier: Attempt[];
  transcripts: Map<number, TranscriptEvent[]>;
  printed: Map<number, Printed>;
  /** What its session at work holds of the machine, planted by `settle`: absent for one in no scope of its own. */
  inUse?: SessionInUse;
  /** The questions of its session waiting on a person, planted by `plantAsk`, and those whose call took an answer (`answerAsk`). */
  asks: SessionAsk[];
  asksTaken: string[];
  /**
   * Whether its harness says what its session holds open at all: false until an ask is planted, true from then on, and true still
   * once every ask of it is gone. A harness that says reports `[]` while none waits; one that cannot say reports nothing, which is
   * no absence (`Sighting.asks`), so the two are not the same view.
   */
  asksSaid: boolean;
  /** Why it waits to be admitted, planted by `plantWait`: said by its view while it is queued, as a pass's `waits` entry says it. */
  waits?: AdmissionWait;
};

/** The outcome a task settled in, which is its phase once settled, or `null` for a task not settled. */
const settledOf = (phase: TaskPhase) => SETTLED_IN[phase];

/** The session a started task of the stand-in runs in. */
const sessionOf = (id: string) => `native-${id}`;

/** The state of a task nothing was filed under: the engine's fold of an empty journal. */
const blank = (taskId: string) => fold(taskId, []);

/** The state of a held task, as the engine folds its filing, its one attempt and what was said to it. */
const stateOf = (id: string, t: TestTask) => ({
  ...blank(id),
  filedAt: t.filedAt,
  brief: t.spec.brief,
  cwd: t.spec.cwd,
  harness: t.spec.harness ?? TEST_HARNESS,
  deadlineSeconds: t.spec.deadlineSeconds,
  resumeFrom: t.spec.resumeFrom,
  config: t.spec.config,
  closeoutSchema: t.spec.closeoutSchema,
  ...(t.spec.holdOpen ? { holdOpen: true as const } : {}),
  ...(t.spec.restartPolicy === 'Always' ? { restartPolicy: 'Always' as const } : {}),
  queued: t.spec.queued === true,
  ...(t.spec.priority === undefined ? {} : { priority: t.spec.priority }),
  ...(t.spec.labels === undefined ? {} : { labels: t.spec.labels }),
  attempts: [...t.earlier, ...(t.attempt ? [t.attempt] : [])],
  said: [...t.said],
  inputs: [...t.inputs],
  stopRequested: t.stopRequested,
  settled: settledOf(t.phase),
  ...(t.waits ? { waits: t.waits } : {}),
});

/**
 * What a task looks like to `view`: a task never filed as the engine reads an empty journal, a held one as `settle` left it. Its
 * `session` is `working` while its attempt is in flight at work (`working`, `quiescent`), and absent in any other phase.
 */
const viewOf = (id: string, t: TestTask | undefined) => {
  if (!t) return { id, state: blank(id), phase: 'pending', sessionId: null, admission: 'queued' } satisfies TaskView;
  const waits = t.spec.queued === true && !t.attempt && settledOf(t.phase) === null;
  return {
    id,
    state: stateOf(id, t),
    phase: t.stopRequested && settledOf(t.phase) === null ? 'stopping' : t.phase,
    ...(t.attempt?.ended === null && AT_WORK_IN[t.phase] ? { session: 'working' as const } : {}),
    sessionId: t.attempt ? sessionOf(id) : null,
    ...(waits ? { admission: 'queued' } : {}),
    ...(waits && t.waits ? { waits: t.waits } : {}),
    ...(t.asksSaid ? { asks: t.asks.map((ask) => ({ ...ask })) } : {}),
    ...(t.asksTaken.length ? { asksTaken: [...t.asksTaken] } : {}),
  } satisfies TaskView;
};

/**
 * How the attempt of a task left in `phase` ended: as the phase settles it, `succeeded` for a turn that ended and waits on a person
 * (`input-required`, as the engine reads `waitsForInput`), and not yet for any other phase.
 */
const endedOf = (phase: TaskPhase) => ATTEMPT_ENDED_IN[phase];

/**
 * What an attempt of the task's current turn carries past the first turn, as the engine starts one (`turnOf`, `core/domain.ts`): its
 * `turn`, the answers given since the turn before it (`nudge`), and the session that turn ended in, which it continues (`resumeFrom`).
 */
const turnFieldsOf = (t: TestTask) => {
  const turn = turnOf({ ...stateOf(t.spec.id, t), attempts: t.earlier });
  if (turn.n === 0) return {};
  return { turn: turn.n, nudge: turn.words ?? '', ...(turn.continues ? { resumeFrom: turn.continues } : {}) };
};

/**
 * The one attempt of the task's current turn, left in `phase`: begun and spawned now, ended as the phase says (`endedOf`), by its
 * harness or, for a stop, by the person who asked, and its session named once it has ended; then `end` over it. The current turn is
 * the one after the last answer (`inputs`): an attempt of a later turn carries its `turn`, the answers it is told (`nudge`) and the
 * session it continues (`resumeFrom`), as the engine's does (`turnFieldsOf`), and the first none of them.
 */
const attemptOf = (t: TestTask, phase: TaskPhase, end: Partial<Attempt>) => {
  const at = new Date().toISOString();
  const outcome = endedOf(phase);
  return {
    n: t.attempt?.n ?? t.earlier.length + 1,
    startedAt: t.attempt?.startedAt ?? at,
    spawnedAt: t.attempt?.spawnedAt ?? at,
    ended: outcome,
    endedAt: outcome ? at : null,
    reason: outcome === null ? null : outcome === 'stopped' ? 'operator' : 'harness',
    nativeId: outcome ? sessionOf(t.spec.id) : null,
    usage: null,
    exitCode: null,
    ...turnFieldsOf(t),
    ...end,
  } satisfies Attempt;
};

/**
 * The task's attempt to lay a settle over: the one it holds, unless that one ended a turn a person has since answered, which the
 * engine's next pass follows with the answer's turn — so it is kept as it ended, among the earlier ones, and the new turn begins.
 */
const turnedOf = (t: TestTask) => {
  if (t.attempt && t.attempt.ended !== null && (t.attempt.turn ?? 0) < t.inputs.length) {
    t.earlier.push(t.attempt);
    t.attempt = null;
  }
  return t;
};

/** The cursor after the first `count` events of a planted transcript: the real reader's (`cursorOf`), its offset the count. */
const plantedCursor = (count: number) => cursorOf(count, new Uint8Array());

/**
 * `transcript` over the tasks a stand-in holds: refuses a task not held, an attempt it has not and a cursor no read gave, as the engine
 * does over Claude Code; then the events planted for the attempt named, or the latest, after the cursor's count, and the cursor after
 * them. A task not started reads no events.
 */
const transcriptOf = (tasks: Map<string, TestTask>) =>
  ((id, after, options = {}) => {
    const refuse = (reason: RefusalReason, message: string) => Effect.fail(new TranscriptRefused({ reason, message }));
    const t = tasks.get(id);
    if (!t) return refuse('UnknownTask', unknownTask(id));
    if (after !== undefined && !isTranscriptCursor(after))
      return refuse(
        'BadArgument',
        `\`${after}\` is not a cursor a transcript read gave. Pass the \`cursor\` the last read returned, or none to read from the start.`,
      );
    const attempts = stateOf(id, t).attempts;
    const named = attemptRefusal(attempts, options.attempt);
    if (named !== undefined) return refuse('BadArgument', named);
    const n = options.attempt ?? attempts.at(-1)?.n;
    const events = n === undefined ? [] : (t.transcripts.get(n) ?? []);
    const from = after === undefined ? 0 : Number(after.split('.')[0]);
    return Effect.succeed({ events: events.slice(from), cursor: plantedCursor(Math.max(from, events.length)) });
  }) satisfies EngineShape['transcript'];

/** The verbs whose asking `io` counts as one read each: what the stand-in answers out of what it holds. */
const READS = ['view', 'list', 'unfinished', 'logs', 'output', 'outputPage', 'inUse', 'transcript'] as const;

/**
 * `verbs` with each read of `READS` counted once as it is asked, and `io`, which answers the count so far: the reads a test's verbs
 * asked, where the engine counts the files it opened. No byte, spawn, write or lock is counted, and no harness observed (`APART`).
 */
const countedOf = <V extends Pick<EngineShape, (typeof READS)[number]>>(verbs: V) => {
  let reads = 0;
  const counted = Object.fromEntries(
    READS.map((verb) => [
      verb,
      (...args: unknown[]) =>
        Effect.suspend(() => {
          reads += 1;
          return Reflect.apply(verbs[verb], verbs, args) as Effect.Effect<unknown, unknown>;
        }),
    ]),
  ) as unknown as Pick<EngineShape, (typeof READS)[number]>;
  const io = () => Effect.sync(() => ({ bytesRead: 0, reads, spawned: 0, writes: 0, locks: 0, lockWaitMs: 0, observed: {} }));
  return { ...verbs, ...counted, io };
};

/**
 * `answer` over what a stand-in holds: refused, and nothing kept, as the engine refuses it (`answerOptionsRefusalOf`, then
 * `answerRefusalOf`: their words and their order), else the answer kept on the task as the engine journals it, which `view` carries
 * as `state.inputs`, and returned. The task is then between attempts until a settle begins the answer's turn, as the engine's next
 * pass does (`turnedOf`). It holds no harness to ask of a turn's `config`, which it keeps as given.
 */
const answerVerbOf = (tasks: Map<string, TestTask>) =>
  ((taskId, text, options) =>
    Effect.gen(function* () {
      const t = tasks.get(taskId);
      const config = options?.config;
      const priority = options?.priority;
      const refused =
        answerOptionsRefusalOf(options ?? {}) ?? answerRefusalOf(taskId, t ? stateOf(taskId, t) : undefined, text, config, priority);
      if (refused !== undefined || !t)
        return yield* Effect.fail(
          new InputRefused(
            typeof refused === 'string'
              ? { reason: 'BadArgument', message: refused }
              : (refused ?? { reason: 'UnknownTask', message: unknownTask(taskId) }),
          ),
        );
      const input: Input = {
        at: new Date().toISOString(),
        text,
        ...(config ? { config } : {}),
        ...(priority !== undefined ? { priority } : {}),
      };
      t.inputs.push(input);
      t.phase = 'between-attempts';
      return input;
    })) satisfies EngineShape['answer'];

/** The two drains as the stand-in keeps them: each put or lifted recorded in `held`, refused as the engine refuses it. */
const drainsOf = (held: Pick<TestEngine, 'drains' | 'sessionDrains'>) =>
  ({
    drain: (holder) =>
      Effect.andThen(
        drainChecked(holder),
        Effect.sync(() => void held.drains.push(holder)),
      ),
    drainSessions: function (given) {
      return Effect.andThen(
        drainSessionsChecked([...arguments]),
        Effect.sync(() => void held.sessionDrains.push(given === null ? null : { graceMs: given.graceMs })),
      );
    },
  }) satisfies Pick<EngineShape, 'drain' | 'drainSessions'>;

/** What a test reads back and moves by hand, beside the layer: see the file's head. */
export type TestEngine = {
  readonly layer: Layer.Layer<Engine>;
  readonly tasks: Map<string, TestTask>;
  readonly filings: string[];
  readonly specs: TestFiling[];
  readonly stopped: string[];
  readonly forgets: { taskIds: string[]; yes: boolean; records?: true }[];
  readonly said: { taskId: string; text: string }[];
  /** Each task an interrupt was asked of, in the order asked, whether or not it was refused. */
  readonly interrupts: string[];
  /** Each ask an answer was asked of, in the order asked, whether or not it was refused. */
  readonly answered: TestAnswer[];
  /** Each holder a drain was put for, or null where one was lifted, in order. */
  readonly drains: (number | null)[];
  /** Each sessions' drain put, by its grace, or null where it was lifted, in order (`drainSessions`); a refused one is not recorded. */
  readonly sessionDrains: ({ graceMs: number } | null)[];
  /** Refuses the next `times` says, whatever the task. */
  readonly refuseSay: (times: number) => void;
  /**
   * Leaves the task `id` in `phase`: `pending` takes its attempt away; `succeeded`, `failed` and `stopped` settle it and end
   * its attempt; any other phase is an attempt in flight. A task stopped before it started settles with no attempt, as the engine
   * settles one, unless `end` is given. `end` is laid over the attempt, field for field, but its `printed`, the text the session
   * printed, which that attempt keeps until a settle gives it another. `input-required` ends the attempt `succeeded`, a turn that ended and
   * waits on a person; once one is answered (`answer`), the next settle begins the answer's turn, a new attempt carrying its `turn`.
   * Throws for a task never filed.
   */
  readonly settle: (id: string, phase: TaskPhase, end?: TestEnd) => TestTask;
  /** Plants the transcript the attempt `n` of the task `id` read, in place of what was planted before. Throws for a task never filed. */
  readonly plantTranscript: (id: string, n: number, events: readonly TranscriptEvent[]) => void;
  /** Plants a question of a task's session waiting on a person, which `view` says and `answerAsk` answers. */
  readonly plantAsk: (id: string, ask: SessionAsk) => void;
  /**
   * Plants why the queued task `id` waits to be admitted (`AdmissionWait`), in place of what was planted before, as a pass's `waits`
   * entry says it: `view` and `list` say it while the task is queued, and `undefined` takes it away. Throws for a task never filed.
   */
  readonly plantWait: (id: string, wait: AdmissionWait | undefined) => void;
  /** Plants what `wall` answers of the machine, in place of a machine that walls. */
  readonly plantWall: (wall: WallRead) => void;
  /**
   * Cuts every question of the task's session that waits on a person, as a holder that let the session go cuts them: its harness
   * goes on saying what it holds open, and says it holds none. Throws for a task never filed.
   */
  readonly cutAsks: (id: string) => void;
  /**
   * Ends the task `id`'s attempt in flight as its harness ended it, failed, and starts the next at work, as a long-lived task restarts;
   * an attempt a settle already ended is kept as it ended. Throws for a task never filed or not started.
   */
  readonly restart: (id: string) => TestTask;
  /** Plants what `kept` answers of the task `id`, in bytes, in place of what was planted before; a task not held is never named. */
  readonly keeps: (id: string, sizes: TestKeeps) => void;
  /** The records no task names, which `strayRecords` answers and removes from: a test pushes its own. */
  readonly strays: TestStray[];
  /** Fails the next `times` asks of `kept` with a `JournalError`, as the engine fails one over a store that does not list. */
  readonly failKept: (times: number) => void;
  /** The record of each `mcpState` read asked, by the server names it was handed, in order: one entry per read. */
  readonly mcpReads: Array<readonly string[]>;
  /**
   * The harness folder each `mcpState` read was handed, one entry a read in the order of `mcpReads`: undefined where it was handed
   * none.
   */
  readonly mcpFolders: Array<string | undefined>;
  /** Plants the state the server `name` reads as, in place of what was planted before; one planted nothing reads `pending`. */
  readonly plantMcpState: (name: string, state: TestMcpState) => void;
  /** Makes every `mcpState` read a look that failed, with `why`; `undefined` lets them read again. */
  readonly failMcpState: (why: string | undefined) => void;
  /**
   * Each `mcpSignIn` asked and not refused, in order: the server's name, the road it took (a callback port: the browser), and the harness
   * folder it was asked under where it was given one.
   */
  readonly signIns: Array<{ readonly name: string; readonly route: McpSignInStarted['route']; readonly folder?: string }>;
  /** Each `mcpSignOut` asked and not refused, by the server's name, in order. */
  readonly signOuts: string[];
  /** Each `mcpSignInCallback` handed on, in order: the server's name and the address pasted, which a test of the stand-in reads. */
  readonly callbacks: Array<{ readonly name: string; readonly url: string }>;
  /**
   * Settles `name`'s waiting sign-in, under `folder` where it was asked under one, on `state`, freeing its callback port, as the real hold
   * does when the server connects or its time is up.
   */
  readonly settleSignIn: (name: string, state: McpSignInState, folder?: string) => void;
  /** Each `harnessSignIn` asked and not refused, by the harness's name, in order. */
  readonly accountSignIns: string[];
  /** How many pasted codes `harnessSignInCode` took: a count only, since a code is kept nowhere, and never its text. */
  readonly accountCodes: { readonly count: number };
};

/**
 * `forget` over the tasks a stand-in holds: each call kept in `forgets`, a task not held or not settled (`settledIn`) refused as
 * the engine refuses it, and, with `yes`, the tasks dropped; its report names each task with no size, and with `records` what was planted
 * of its sessions' records. And `removeRecords` over the same, refused the same (`recordsGone`).
 */
const forgetVerbsOf = (
  tasks: Map<string, TestTask>,
  forgets: TestEngine['forgets'],
  sizes: Map<string, TestKeeps>,
  settledIn: (id: string) => unknown,
) => {
  const unsettled = (taskIds: readonly string[]) => {
    const id = taskIds.find((each) => !settledIn(each));
    if (id === undefined) return undefined;
    return tasks.has(id)
      ? { reason: 'WrongState' as const, taskId: id, message: `${id} has not settled: stop it first` }
      : { reason: 'UnknownTask' as const, taskId: id, message: `no task ${id} in this store` };
  };
  return {
    forget: (taskIds, options) =>
      Effect.gen(function* () {
        const yes = options?.yes === true;
        forgets.push({ taskIds: [...taskIds], yes, ...(options?.records ? { records: true } : {}) });
        const refused = unsettled(taskIds);
        if (refused) return yield* Effect.fail(new ForgetRefused(refused));
        const gone = options?.records ? recordsGone(taskIds, sizes, yes) : undefined;
        if (yes) for (const id of taskIds) tasks.delete(id);
        const sessionsOf = (i: number) =>
          gone?.[i]?.sessions.map(({ name, ...records }) => ({ name, files: [], left: [], records: [records] })) ?? [];
        return {
          forgotten: yes,
          tasks: taskIds.map((taskId, i) => ({ taskId, journalBytes: 0, feedLines: 0, sessions: sessionsOf(i) })),
        };
      }),
    removeRecords: (taskIds, options) =>
      Effect.suspend(() => {
        const refused = unsettled(taskIds);
        if (refused) return Effect.fail(new RecordsRefused(refused));
        return Effect.succeed({ removed: options?.yes === true, tasks: recordsGone(taskIds, sizes, options?.yes === true) });
      }),
  } satisfies Pick<EngineShape, 'forget' | 'removeRecords'>;
};

/**
 * `interrupt` over what a stand-in holds: every ask noted in `interrupts`, whether it was taken or refused, and refused in the engine's
 * own words for a task it does not hold, one settled, and one whose attempt has not started. Any attempt in flight has a turn to end:
 * a stand-in holds no sighting to read a session between turns by.
 */
const interruptAskedOf =
  (tasks: Map<string, TestTask>, interrupts: string[], settledIn: (id: string) => string | null, harnesses: TestHarnesses) =>
  (taskId: string) =>
    Effect.gen(function* () {
      interrupts.push(taskId);
      const refuse = (reason: RefusalReason, message: string) => Effect.fail(new InterruptRefused({ reason, message }));
      const t = tasks.get(taskId);
      if (!t) return yield* refuse('UnknownTask', unknownTask(taskId));
      const on = harnesses.runsOn(t.spec.harness);
      if (!harnesses.takes('interrupt', on)) return yield* refuse('Unsupported', notInterruptible(on));
      if (settledIn(taskId))
        return yield* refuse('WrongState', `\`${taskId}\` has settled (${t.phase}): no session of it is running, and no turn is in it.`);
      if (!t.attempt) return yield* refuse('WrongState', `\`${taskId}\` has not started an attempt yet, so there is no turn to end.`);
      return { at: new Date().toISOString(), attempt: t.attempt.n };
    });

/**
 * `answerAsk` over what a stand-in holds: every answer noted in `answered`, whether it was taken or refused, and refused in the
 * engine's own words for a task it does not hold, one settled, one whose attempt has not started, and an ask its session does not hold
 * open — which a stand-in holds only where one was planted (`plantAsk`). Taken, the ask leaves `asks` and joins `asksTaken`, as a
 * held call that took an answer leaves it on the session's record.
 */
const answerAskedOf =
  (tasks: Map<string, TestTask>, answered: TestAnswer[], settledIn: (id: string) => string | null, harnesses: TestHarnesses) =>
  (taskId: string, given: Answering) =>
    Effect.gen(function* () {
      answered.push({ taskId, id: given.id, answers: given.answers });
      const refuse = (reason: RefusalReason, message: string) => Effect.fail(new AnswerRefused({ reason, message }));
      const t = tasks.get(taskId);
      if (!t) return yield* refuse('UnknownTask', unknownTask(taskId));
      const on = harnesses.runsOn(t.spec.harness);
      if (!harnesses.takes('answerAsk', on)) return yield* refuse('Unsupported', noCallHeld(on));
      if (settledIn(taskId))
        return yield* refuse('WrongState', `\`${taskId}\` has settled (${t.phase}): no session of it is running, and no turn is in it.`);
      if (!t.attempt) return yield* refuse('WrongState', `\`${taskId}\` has not started an attempt yet, so there is no turn to end.`);
      if (!t.asks.some((ask) => ask.id === given.id)) {
        return yield* refuse(
          'WrongState',
          `\`${taskId}\` has no ask \`${given.id}\` waiting on a person: read its asks again, and answer one its session still holds open.`,
        );
      }
      t.asks = t.asks.filter((ask) => ask.id !== given.id);
      t.asksTaken = [...t.asksTaken, given.id];
      return { at: new Date().toISOString(), attempt: t.attempt.n };
    });

/**
 * `say` over what a stand-in holds: the words journalled on the task and noted in `said`, with where its transcript stood (`after`), or
 * kept for the first attempt of a task not started (`ahead`), and refused in the engine's own words for a task it does not hold, one
 * settled, one that runs a command, asked before it started, one asked to stop before it started, and the next `refuseSay` asks.
 */
const sayAskedOf =
  (
    tasks: Map<string, TestTask>,
    said: { taskId: string; text: string }[],
    sayRefusals: { left: number },
    settledIn: (id: string) => string | null,
  ) =>
  (taskId: string, text: string, { by, actor }: SayOptions = {}) =>
    Effect.gen(function* () {
      const refuse = (reason: RefusalReason, message: string) => Effect.fail(new SayRefused({ reason, message }));
      if (typeof text !== 'string' || !text.trim())
        return yield* refuse('BadArgument', '`text` is empty. Give the words the session should hear.');
      const t = tasks.get(taskId);
      if (!t) return yield* refuse('UnknownTask', unknownTask(taskId));
      if (settledIn(taskId))
        return yield* refuse('WrongState', `\`${taskId}\` has settled (${t.phase}): no session of it is running to hear anything.`);
      if (!t.attempt && t.spec.config?.command !== undefined)
        return yield* refuse('Unsupported', `\`${taskId}\` runs a command, which reads nothing: there is no session to hear anything.`);
      if (!t.attempt && t.stopRequested)
        return yield* refuse('WrongState', `\`${taskId}\` has been asked to stop: its session is being stopped, not steered.`);
      if (t.attempt && sayRefusals.left > 0) {
        sayRefusals.left -= 1;
        return yield* refuse('WrongState', `${taskId}'s attempt is not running yet: ask again`);
      }
      const last = t.attempt ? t.transcripts.get(t.attempt.n)?.at(-1) : undefined;
      const heard: Said = {
        at: new Date().toISOString(),
        attempt: t.attempt?.n ?? 1,
        text,
        after: last === undefined ? null : { kind: last.kind, id: last.id },
        ...(t.attempt ? {} : { ahead: true as const }),
        ...(by === undefined ? {} : { by }),
        ...(actor === undefined ? {} : { actor }),
      };
      t.said.push(heard);
      said.push({ taskId, text });
      return heard;
    });

/** What a stand-in holds that its kept verbs read and write: the tasks, and what each verb was asked. */
type Held = Omit<
  TestEngine,
  | 'layer'
  | 'refuseSay'
  | 'settle'
  | 'keeps'
  | 'failKept'
  | 'plantAsk'
  | 'plantWait'
  | 'plantWall'
  | 'cutAsks'
  | 'plantTranscript'
  | 'restart'
  | 'plantMcpState'
  | 'failMcpState'
  | 'mcpReads'
  | 'mcpFolders'
  | 'signIns'
  | 'signOuts'
  | 'callbacks'
  | 'settleSignIn'
  | 'accountSignIns'
  | 'accountCodes'
>;

/** The kept verbs over what a stand-in holds. */
const keptOf = (
  held: Held,
  sayRefusals: { left: number },
  sizes: Map<string, TestKeeps>,
  keptFailures: { left: number },
  harnesses: TestHarnesses,
) => {
  const { tasks, filings, specs, stopped, forgets, said, interrupts, answered } = held;
  const settledIn = (id: string) => {
    const t = tasks.get(id);
    return t ? settledOf(t.phase) : null;
  };
  return {
    file: (spec) =>
      Effect.sync(() => {
        const filed: TestFiling = { ...spec, id: spec.id ?? `t-${filings.length + 1}` };
        filings.push(filed.id);
        specs.push(filed);
        tasks.set(filed.id, {
          spec: filed,
          phase: 'pending',
          filedAt: new Date().toISOString(),
          stopRequested: false,
          said: [],
          inputs: [],
          attempt: null,
          earlier: [],
          transcripts: new Map(),
          printed: new Map(),
          asks: [],
          asksTaken: [],
          asksSaid: false,
        });
        return filed.id;
      }),
    view: (id) => Effect.sync(() => viewOf(id, tasks.get(id))),
    list: (...args) => {
      const refused = listRefusalOf(args);
      if (refused) return Effect.fail(new ListRefused({ reason: 'BadArgument', message: refused }));
      const [taskIds] = args;
      const ids = taskIds === undefined ? [...tasks.keys()] : [...new Set(taskIds)];
      return Effect.succeed({ views: ids.map((id) => viewOf(id, tasks.get(id))), unreadable: [] });
    },
    unfinished: () =>
      Effect.sync(() => {
        const views = [...tasks].map(([id, t]) => viewOf(id, t));
        return {
          views: views.filter(({ state }) => state.settled === null || state.attempts.at(-1)?.ended === null),
          unreadable: [],
        };
      }),
    stop: (id) =>
      Effect.gen(function* () {
        const t = tasks.get(id);
        if (!t) return yield* Effect.fail(new StopRefused({ reason: 'UnknownTask', message: unknownTask(id) }));
        if (settledIn(id))
          return yield* Effect.fail(
            new StopRefused({ reason: 'WrongState', message: `\`${id}\` has settled (${t.phase}): there is nothing left to stop.` }),
          );
        t.stopRequested = true;
        stopped.push(id);
      }),
    logs: (id) => Effect.sync(() => (tasks.get(id)?.attempt ? '(the test engine keeps no logs)' : '(no session yet)')),
    feed: () => Effect.succeed({ entries: [], cursor: 0 }),
    ...outputVerbsOf(tasks),
    inUse: (id) =>
      Effect.sync(() => {
        const t = tasks.get(id);
        return t?.attempt && t.attempt.ended === null ? t.inUse : undefined;
      }),
    say: sayAskedOf(tasks, said, sayRefusals, settledIn),
    interrupt: interruptAskedOf(tasks, interrupts, settledIn, harnesses),
    answerAsk: answerAskedOf(tasks, answered, settledIn, harnesses),
    answer: answerVerbOf(tasks),
    transcript: transcriptOf(tasks),
    ...forgetVerbsOf(tasks, forgets, sizes, settledIn),
    kept: keptVerbOf(tasks, sizes, keptFailures),
    strayRecords: strayRecordsVerbOf(held.strays),
  } satisfies Partial<EngineShape>;
};

/** The task `id` of `tasks`, for a hand that moves it: thrown for one never filed, in words saying what to do `before` it. */
const taskFor = (tasks: Map<string, TestTask>, id: string, before: string) => {
  const t = tasks.get(id);
  if (!t) throw new Error(`the test engine holds no task ${id}: file it before ${before}`);
  return t;
};

/**
 * The task `id` started again: the attempt it had kept, now an earlier one — as it ended, where a settle ended it, else failed now — and a
 * new attempt at work in its place.
 */
const restartIn = (tasks: Map<string, TestTask>, id: string) => {
  const t = tasks.get(id);
  if (!t?.attempt) throw new Error(`the test engine holds no started task ${id}: settle it at work before restarting it`);
  t.earlier.push(t.attempt.ended ? t.attempt : attemptOf(t, 'failed', {}));
  t.attempt = null;
  t.attempt = attemptOf(t, 'working', {});
  t.phase = 'working';
  return t;
};

/**
 * A stand-in with no task on it, and the layer that serves it: new at each call, so two share nothing.
 *
 * @param options The harnesses the stand-in has, each with what it declares; the stand-in's own (`testHarnesses`) where none are
 *   given.
 * @returns The layer a test gives where the `Engine` service is asked, and what it reads back and moves by hand (`TestEngine`).
 */
export const testEngine = (options: { readonly harnesses?: readonly HarnessDeclared[] } = {}) => {
  const harnesses = testHarnessesOf(options.harnesses ?? testHarnesses());
  const held = {
    tasks: new Map<string, TestTask>(),
    filings: [] as string[],
    specs: [] as TestFiling[],
    stopped: [] as string[],
    forgets: [] as TestEngine['forgets'],
    said: [] as { taskId: string; text: string }[],
    interrupts: [] as string[],
    answered: [] as TestAnswer[],
    drains: [] as (number | null)[],
    sessionDrains: [] as ({ graceMs: number } | null)[],
    strays: [] as TestStray[],
  };
  const sayRefusals = { left: 0 };
  const sizes = new Map<string, TestKeeps>();
  const keptFailures = { left: 0 };
  const machine: { wall: WallRead } = { wall: { kind: 'walls', program: '/usr/bin/bwrap' } };
  const mcp = mcpHeld();
  const signIn = signInHeld();
  const account = accountSignInHeld(harnesses.declared.map((h) => h.name));
  const layer = Layer.succeed(Engine)(
    Engine.of({
      ...countedOf(keptOf(held, sayRefusals, sizes, keptFailures, harnesses)),
      ...declaredVerbsOf(harnesses, { mcpState: mcp.mcpState, ...signIn.verbs }),
      ...drainsOf(held),
      ...account.verbs,
      ...unkeptVerbs(),
      hold: () => Effect.succeed(null),
      wall: () => Effect.sync(() => machine.wall),
    }),
  );
  const settle = (id: string, phase: TaskPhase, end?: TestEnd) => {
    const t = turnedOf(taskFor(held.tasks, id, 'settling it'));
    const never = UNSTARTED_IN[phase];
    const unstarted = never === 'always' || (never === 'unless-it-ran' && !t.attempt && !end);
    const { printed, inUse, ...over } = end ?? {};
    t.attempt = unstarted ? null : attemptOf(t, phase, over);
    if (printed && t.attempt) t.printed.set(t.attempt.n, printed);
    if (inUse) t.inUse = inUse;
    t.phase = phase;
    return t;
  };
  const asking = (id: string, what: string, asks: (held: SessionAsk[]) => SessionAsk[]) => {
    const t = taskFor(held.tasks, id, `${what} its asks`);
    t.asks = asks(t.asks);
    t.asksSaid = true;
  };
  const plantAsk = (id: string, ask: SessionAsk) => asking(id, 'planting', (now) => [...now, { ...ask }]);
  const cutAsks = (id: string) => asking(id, 'cutting', () => []);
  const plantWait = (id: string, wait: AdmissionWait | undefined) => {
    const t = taskFor(held.tasks, id, 'planting its wait');
    if (wait === undefined) delete t.waits;
    else t.waits = wait;
  };
  const plantWall = (wall: WallRead) => void Object.assign(machine, { wall });
  const plantTranscript = (id: string, n: number, events: readonly TranscriptEvent[]) =>
    void taskFor(held.tasks, id, 'planting its transcript').transcripts.set(n, [...events]);
  const refuseSay = (times: number) => void Object.assign(sayRefusals, { left: times });
  const keeps = (id: string, planted: TestKeeps) => void sizes.set(id, planted);
  const failKept = (times: number) => void Object.assign(keptFailures, { left: times });
  return {
    layer,
    ...held,
    ...mcp.read,
    ...signIn.read,
    ...account.read,
    refuseSay,
    settle,
    keeps,
    failKept,
    plantAsk,
    plantWait,
    plantWall,
    cutAsks,
    plantTranscript,
    restart: (id: string) => restartIn(held.tasks, id),
  };
};
