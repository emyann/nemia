/**
 * Where a run's time went: the timeline of its tries, their checks, the queue waits and the wall time, off the engine's views of
 * their tasks, each carrying when it was filed (`State.filedAt`).
 *
 * Pure, as `tick/assess.ts` is: data in, a timeline out. `views.verb.ts` reads the views and hands them here, and nothing here reads a
 * disk or calls the engine.
 */
import { checkTasksOf, type Run } from '../record/record.ts';
import { roundIn } from '../status/status.ts';
import { durationWord, rebuiltCache, sumUsage, type Consumed } from '../usage/usage.ts';
import { hasStarted } from '../wait/wait.ts';
import type { StepSpec } from '../step/step.ts';
import { loopSpan } from '../workflow/index.ts';
import { answerWaitOf, tryOfTurn, turnOf, turnsOn, turnSpanOf, type TurnSpan, type TurnTry } from './turns.ts';
import { loadedRowsOf, skillReadsOf } from '../skills/index.ts';
import type { AttemptEnd, EngineOutcome, SpanAt } from 'objects';

/** How an attempt ended, or a task settled, as the runtime records it: its `Outcome`, written out because this file imports no runtime. */
export type { EngineOutcome };

/**
 * Why an attempt ended, as the runtime records it: its `EndReason`, written out because this file imports no runtime, and held equal to
 * it in `runtime-client.ts` (`attemptReasonHeld`).
 */
export type AttemptReason = Exclude<AttemptEnd, 'budget' | 'unsigned'>;

/**
 * An attempt's clock, and what it consumed, as the engine's `Attempt` keeps them: named here because this file does not import the
 * engine. decide.verb.ts hands `timeline` the engine's views, which have this shape.
 */
export type AttemptClock = {
  startedAt: string;
  spawnedAt: string | null;
  endedAt: string | null;
  reason: AttemptReason | null;
  usage: Consumed | null;
  resumeFrom?: string;
  /**
   * How it ended — `succeeded` once it ended with its statement made — the turn of a task held open it ran, and the closeout it signed,
   * as the engine's `Attempt` keeps them.
   */
  ended?: EngineOutcome | null;
  turn?: number;
  closeout?: unknown;
  /** The skills it loaded by the Skill tool, by bare name, and the files it touched, relative to its `cwd`, where its end says. */
  skills?: readonly string[];
  files?: readonly string[];
  /** A limit its harness said it ended the session at — `budget`, the step's cap — carried by the runtime and judged here (`taskSpend`). */
  limit?: string;
};

/**
 * A task as the timeline reads it off the engine's view: its brief, when it was filed (`filedAt`, absent on a view of a task never
 * filed), its attempts, whether it settled, and what the attempt in flight has consumed and spent so far; and, for a task held open,
 * the engine's word for it and whether a person closed it (`signedAndHeld`).
 */
export type TaskClock = {
  phase?: string;
  state: {
    brief: string;
    /** The harness it was filed on, by name; absent for the default one. */
    harness?: string;
    /** The folder the session started in, which the files its attempts touched are relative to. */
    cwd?: string;
    filedAt?: string;
    attempts: readonly AttemptClock[];
    settled: EngineOutcome | null;
    closed?: boolean;
  };
  usage?: Consumed;
  /** What the attempt in flight has spent so far, as its harness last said it: dollars, and when (`TaskView.spent`). */
  spent?: { usd: number; at: string };
};

/** What the filing readers read of a task's view: when it was filed (`State.filedAt`). */
type Filed = { readonly state: { readonly filedAt?: string } };

/**
 * A task held open whose turn signed, with nothing more to come of it but by a person's word: waiting for that word (the engine's
 * `input-required`), or closed, which the engine settles as it signed on its next pass. Nothing runs, as nothing runs of a settled task:
 * `phaseOfView` reads it as the session it signed, and the timeline as a session that ended. Pure, and here because this file is.
 * @param v The engine's view of the task.
 */
export const signedAndHeld = (v: TaskClock) =>
  !v.state.settled && (v.phase === 'input-required' || (v.state.closed === true && v.state.attempts.at(-1)?.ended === 'succeeded'));

/** Whether a task's session has ended: settled, or signed and held open (`signedAndHeld`). */
const isOver = (view: TaskClock) => view.state.settled !== null || signedAndHeld(view);

/** What is said of the run time of what is still running. */
const STILL_RUNNING = 'still running, no end yet';

/**
 * What the attempts of one task that `mine` keeps consumed, summed (`sumUsage`): a settled attempt's usage off the engine's record, the
 * one in flight off the view, and an attempt that never started left out. Undefined where nobody measured it. An attempt that continued a
 * session and rebuilt its cache is counted in `rebuiltCaches` (`rebuiltCache`): only the attempt knows it was resumed.
 */
const usageOf = (view: TaskClock | undefined, mine: (a: AttemptClock) => boolean) =>
  view
    ? sumUsage(
        view.state.attempts
          .filter((a) => a.reason !== 'unstartable' && mine(a))
          .map((a) => {
            const u = a.endedAt ? a.usage : view.usage;
            return u && rebuiltCache(u, a.resumeFrom !== undefined) ? { ...u, rebuiltCaches: 1 } : u;
          }),
      )
    : undefined;

/**
 * What one task's session consumed, every try's turns of it together (`usageOf`). Undefined where nobody measured it.
 * @param view The engine's view of the task; undefined where the engine has no record of it.
 */
export const taskUsage = (view: TaskClock | undefined) => usageOf(view, () => true);

/**
 * What try `i` of `tries` consumed itself: the attempts of its session that fall to it (`tryOfTurn`), so the tries of a session add up to
 * `taskUsage`. Undefined where nobody measured it, and for a try that ran no turn: one a recheck reached, or one whose turn has no attempt.
 * @param tries A step's tries, in the order they were filed.
 * @param i The index in `tries` of the try asked about.
 * @param view The engine's view of that try's task; undefined where the engine has no record of it.
 */
export function tryUsage(tries: readonly TurnTry[], i: number, view: TaskClock | undefined) {
  const taskId = tries[i]?.taskId;
  if (!taskId) return undefined;
  const turns = turnsOn(tries, taskId);
  return usageOf(view, (a) => tryOfTurn(turns, a.turn ?? 0) === i);
}

/**
 * How long a try ran itself: from the first spawn of its own turn to that turn's last end. `endedAt` and `ms` are null while it runs, and
 * where the record does not say its end; `said` is the time in words, or why there is none.
 */
export type TryRan = { spawnedAt: string; endedAt: string | null; ms: number | null; said: string };

/**
 * How long try `i` of `tries` ran itself (`TryRan`): the attempts of its session that fall to it (`tryOfTurn`), turn by turn as a
 * session's `ranMs` counts them, so the tries of a session add up to it. A try a later one answered has ended, whatever the session does
 * since. Null for a try none of whose attempts spawned: one a recheck reached, or one whose turn has not started or was heard with
 * another's.
 * @param tries A step's tries, in the order they were filed.
 * @param i The index in `tries` of the try asked about.
 * @param view The engine's view of that try's task; undefined where the engine has no record of it.
 */
export function tryRan(tries: readonly TurnTry[], i: number, view: TaskClock | undefined) {
  const taskId = tries[i]?.taskId;
  if (!taskId || !view) return null;
  const turns = turnsOn(tries, taskId);
  const own = view.state.attempts.filter((a) => tryOfTurn(turns, a.turn ?? 0) === i);
  const spawnedAt = own.find((a) => a.spawnedAt)?.spawnedAt;
  if (!spawnedAt) return null;
  const answered = turns.slice(i + 1).some((t) => t !== null);
  if (!answered && !isOver(view)) return { spawnedAt, endedAt: null, ms: null, said: STILL_RUNNING } satisfies TryRan;
  const ms = ranOf(own);
  return { spawnedAt, endedAt: own.at(-1)?.endedAt ?? null, ms, said: ms === null ? 'not known' : durationWord(ms) } satisfies TryRan;
}

/**
 * What a step's current try consumed (`tryUsage`), or, where a recheck reached it, the last try before it that ran a turn of its session.
 * @param tries A step's tries, in the order they were filed, the current one last.
 * @param view The engine's view of the current try's task; undefined where the engine has no record of it.
 */
export function currentUsage(tries: readonly TurnTry[], view: TaskClock | undefined) {
  const taskId = tries.at(-1)?.taskId;
  if (!taskId) return undefined;
  return tryUsage(tries, tryOfTurn(turnsOn(tries, taskId), tries.length), view);
}

/**
 * One task on the clock: a try's session, or its check.
 *
 * `filedAt` is when the task was filed, off its view (`State.filedAt`), and null where the engine has no filing of it. `spawnedAt` is its
 * first attempt's spawn, `endedAt` its last attempt's end once the task settled. A task waits for a slot between being filed and its
 * first attempt, so `queuedMs` — filed → spawned — is the slot wait and the spawn; `ranMs` is spawned → ended,
 * gaps between attempts included — but for a task held open, turn by turn: each turn's first spawn to its last end, summed, since between
 * the turn that signed and the next a person was deciding, and nothing ran. Each is null where it cannot be measured, never 0.
 *
 * `at` is where the task stands: `unknown` to the engine; `queued`, filed and no attempt yet; `starting`, a slot taken and not spawned;
 * `running`, spawned and not settled; `ended`, settled after it spawned, or held open and signed, waiting on a person's word or closed on
 * it (`signedAndHeld`); `unspawned`, settled before it ever spawned — stopped in the queue, or never startable. `queued` and `ran` are the
 * two times in words: a duration, or why there is none.
 */
export type TaskSpan = {
  taskId: string;
  at: SpanAt;
  filedAt: string | null;
  spawnedAt: string | null;
  endedAt: string | null;
  attempts: number;
  queuedMs: number | null;
  ranMs: number | null;
  queued: string;
  ran: string;
};

/**
 * One try of a step on the clock. `round` is the round of its loop it was filed in (`roundIn`). `session` is its session's task; null on
 * a try a recheck reached, which ran no session of its own — `sessionOf` names the try whose session it is. `check` is its check's task,
 * null for a try whose check was never filed. `used` is what it consumed itself (`tryUsage`), so the tries of one session add up to what
 * the session did: absent on a recheck's try, on one whose turn has no attempt, and where nobody measured it. `ran` is how long it ran
 * itself (`tryRan`), which adds up to the session's the same way: null for a try that ran nothing, or nothing yet. `turn` is
 * the turn of that earlier try's session a try ran, where it answered it (`turnOf`): absent on a try that owns its session and on a
 * recheck's.
 */
export type TimelineTry = {
  try: number;
  round: number;
  session: TaskSpan | null;
  sessionOf: number | null;
  check: TaskSpan | null;
  /** Each of its checks by name, where its step has several (`checks:`), a check not filed yet left out; absent for one check. */
  checks?: Array<{ name: string; span: TaskSpan }>;
  used?: Consumed;
  ran: TryRan | null;
  /** The skills its session loaded, one row each (`loadsOf`); null where its session did not say or it ran none of its own. */
  skills: Array<{ skill: string; by: 'tool' | 'path'; file: string | null }> | null;
  turn?: TurnSpan;
  /**
   * The sentence of a try with no session of its own, in the words a person reads: that it answered try N's session — with how long the
   * step waited for the answer where it asked one, and that its turn has not spawned where it has not — or that a recheck
   * reached it; null on a try that owns one.
   */
  said: string | null;
};

/**
 * The time of several tasks together: a round of a loop (`loop` and `round`), counting the steps that round files again (`loopSpan`) — a
 * step before the loop or after it is in no round — or the whole run's, every step's (both null). `tasks` counts the sessions and checks in
 * it — a recheck's try adds its check, and not its session again — and `inFlight` those that have not ended. `queuedMs` sums the queue
 * times that are known, and `ranMs` the run times of the tasks that ended: sums, so a fan-out's run time is more than its wall. `wallMs` is
 * first filed → last ended, null while a task is in flight or a filing is not known. `queued`, `ran` and `wall` are the three in words,
 * each saying what it leaves out.
 */
export type TimelineTotal = {
  /** The looping step whose loop this is a round of; null for the run's total. */
  loop: string | null;
  round: number | null;
  tasks: number;
  inFlight: number;
  queuedMs: number;
  ranMs: number;
  wallMs: number | null;
  queued: string;
  ran: string;
  wall: string;
};

/**
 * A run's wait for a run slot (`WF_MAX_RUNS`), on a run the cap held (`slotHeldAt`): from `createdAt` — or, on a run that waited on runs
 * (`--after`), from the pass the cap first held it, since the wait before was for those runs — to its first task's filing. `filedAt` is
 * that filing, null while nothing is filed or when no view says when it was; `ms` the wait, null where it cannot be measured; `queued`
 * the wait in words: a duration, `still waiting` while nothing is filed, and `not known` where no view says when the first task was
 * filed.
 */
export type SlotWait = { from: string; filedAt: string | null; ms: number | null; queued: string };

/**
 * Where a run's time went: every step's tries, in the record's order; a total per round of each loop, by loop — and the run's, which counts
 * its wait for a run slot as queued time — and that wait, on a run the cap held (`slot`; null on any other).
 */
export type Timeline = { steps: Record<string, TimelineTry[]>; rounds: TimelineTotal[]; run: TimelineTotal; slot: SlotWait | null };

/**
 * Where a run's time went, per try and per check of every step, off the engine's views of their tasks and the run's `tries`. Pure.
 *
 * `views` must hold every task of every try — the tries behind the current one too, and each try's check; a task it does not hold reads as
 * one the engine has no record of. Each task's filing time is its view's (`State.filedAt`); a task without one has its queue time `not
 * known`. A step not filed has no try on the clock.
 *
 * `steps` are the workflow the run is judged by — the one it froze (`stepsOf`) — whose loops its rounds are of. Without them no round is
 * totalled. A round counts the steps its loop files again (`loopSpan`), and a step before the loop or after it is in no round. The rounds
 * go by loop, in the workflow's order, then by round: the rounds of two loops are not the same rounds. A session several tries share is
 * counted once in the totals, on the try that filed it; how long it ran and what it consumed is each try's own (`tryRan`, `tryUsage`).
 * @param run The run whose time is read.
 * @param views The engine's views of the run's tasks, by task id.
 * @param steps The workflow the run is judged by, the one it froze.
 */
export function timeline(run: Run, views: ReadonlyMap<string, TaskClock>, steps: readonly StepSpec[]) {
  const loops = steps.filter((s) => s.loop);
  const loopOf = new Map(loops.flatMap((looping) => loopSpan(steps, looping).map((name) => [name, looping.name] as const)));
  const byStep: Record<string, TimelineTry[]> = {};
  const counted: Array<{ loop: string | null; round: number; span: TaskSpan }> = [];
  for (const [name, record] of Object.entries(run.steps)) {
    const earlier = record.tries ?? [];
    const tries = [
      ...earlier.map((t, i) => ({
        taskId: t.taskId,
        check: t.check?.taskId,
        named: t.check?.tasks ? checkTasksOf(t.check) : [],
        round: roundIn({ taskId: null, tries: earlier.slice(0, i) }),
        cause: t.cause,
      })),
      ...(record.taskId
        ? [
            {
              taskId: record.taskId,
              check: record.check?.taskId,
              named: record.check?.tasks ? checkTasksOf(record.check) : [],
              round: roundIn(record),
            },
          ]
        : []),
    ];
    byStep[name] = tries.map((t, i) => {
      const first = tries.findIndex((u) => u.taskId === t.taskId);
      const session = t.taskId !== null && first === i ? spanOf(t.taskId, views.get(t.taskId)) : null;
      const check = t.check ? spanOf(t.check, views.get(t.check)) : null;
      const named = t.named.flatMap(([checkName, id]) => (views.has(id) ? [{ name: checkName, span: spanOf(id, views.get(id)) }] : []));
      const others = named.filter((c) => c.span.taskId !== t.check).map((c) => c.span);
      for (const span of [session, check, ...others]) if (span) counted.push({ loop: loopOf.get(name) ?? null, round: t.round, span });
      const view = t.taskId === null ? undefined : views.get(t.taskId);
      const used = tryUsage(tries, i, view);
      const turn = turnIn(tries, i, view);
      const shared = { ...(used ? { used } : {}), ...(turn ? { turn } : {}), ...(t.named.length ? { checks: named } : {}) };
      const sessionOf = first === i ? null : first + 1;
      return {
        try: i + 1,
        round: t.round,
        session,
        sessionOf,
        check,
        ran: tryRan(tries, i, view),
        said: sessionOf === null ? null : sharedSessionSaid(sessionOf, turn),
        skills: session ? loadsOf(view) : null,
        ...shared,
      };
    });
  }
  const rounds = loops.flatMap((looping) => {
    const of = counted.filter((c) => c.loop === looping.name);
    return [...new Set(of.map((c) => c.round))]
      .sort((a, b) => a - b)
      .map((round) =>
        totalOf(
          looping.name,
          round,
          of.filter((c) => c.round === round).map((c) => c.span),
        ),
      );
  });
  const slot = slotWaitOf(run, views);
  return {
    steps: byStep,
    rounds,
    run: totalOf(
      null,
      null,
      counted.map((c) => c.span),
      slot,
    ),
    slot,
  };
}

/**
 * What one try's session loaded (`loadedRowsOf`): each skill its ended attempts loaded by the Skill tool, and each SKILL.md they read
 * (`skillReadsOf`). Null, not measured, where no attempt ended or an ended attempt does not say its skills, as `skillsLoadedOf` is.
 * @param view The engine's view of the try's session task.
 */
function loadsOf(view: TaskClock | undefined) {
  const ends = (view?.state.attempts ?? []).filter((a) => a.ended !== null && a.ended !== undefined);
  if (!view || !ends.length || !ends.every((a) => a.skills !== undefined)) return null;
  const tool = ends.flatMap((a) => [...(a.skills ?? [])]);
  const read = skillReadsOf(
    ends.flatMap((a) => [...(a.files ?? [])]),
    view.state.cwd,
  );
  return loadedRowsOf(tool, read).map(({ skill, by, file }) => ({ skill, by, file }));
}

/** The turn of an earlier try's session that try `i` of `tries` ran (`TurnSpan`), off the view of its task; undefined where it ran none. */
function turnIn(tries: readonly TurnTry[], i: number, view: TaskClock | undefined) {
  const turn = turnOf(tries, i);
  if (turn === null) return undefined;
  return turnSpanOf(view?.state.attempts ?? [], turn, view !== undefined && isOver(view));
}

/**
 * The sentence of a try that ran no session of its own: where it answered try `of`'s session, that and the wait for the answer (said where
 * the turn before it signed off blocked), or that its turn has not spawned; otherwise that a recheck reached it. How long the turn ran is
 * the try's `ran`.
 */
function sharedSessionSaid(of: number, turn: TurnSpan | undefined) {
  if (!turn) return `its session is try ${of}'s, checked again`;
  const wait = answerWaitOf({ turn });
  const parts = [
    ...(turn.asked ? [wait === null ? 'the wait for the answer not known' : `waited ${durationWord(wait)} for the answer`] : []),
    ...(turn.spawnedAt ? [] : ['not spawned']),
  ];
  return [`answered try ${of}'s session`, parts.join(', ')].filter(Boolean).join(': ');
}

/** A run's wait for a run slot (`SlotWait`), off its record and its tasks' views; null on a run the cap never held. */
function slotWaitOf(run: Run, views: ReadonlyMap<string, Filed>) {
  if (!run.slotHeldAt) return null;
  const from = run.after?.length ? run.slotHeldAt : run.createdAt;
  if (!hasStarted(run)) return { from, filedAt: null, ms: null, queued: 'still waiting' };
  const filedAt = firstFiledAt(run, views);
  const ms = between(from, filedAt);
  return { from, filedAt, ms, queued: ms === null ? 'not known' : durationWord(ms) };
}

/**
 * When the run could first be at work: the earliest filing of any task of any try of any step — a session's or a check's — off the
 * views it is handed (`State.filedAt`), which must hold every try's task and check. Null while nothing of the run is filed, and for a
 * run none of whose tasks' views says one. Pure.
 *
 * Not the record's `createdAt`: a run started `--after` runs, or held for a run slot, is created long before anything of it is filed. And
 * not when its parents succeeded, which nothing writes down: the tick files the roots on the pass that reads them succeeded.
 * @param run The run whose tries' tasks are read.
 * @param views What the engine knows of when each task was filed, by task id.
 */
export function firstFiledAt(run: Run, views: ReadonlyMap<string, Filed>) {
  const tasks = Object.values(run.steps).flatMap((record) => [
    ...(record.tries ?? []).flatMap((t) => [t.taskId, t.check?.taskId]),
    record.taskId,
    record.check?.taskId,
  ]);
  return (
    tasks
      .flatMap((id) => {
        const at = id ? views.get(id)?.state.filedAt : undefined;
        return at === undefined ? [] : [at];
      })
      .sort()[0] ?? null
  );
}

/**
 * When a run started, as a person is told it: its first filing (`firstFiledAt`); for a run that has started and none of whose tasks'
 * views says when it was filed (`views` held none of them), its `createdAt`, the best there is; null while nothing of it is filed. Pure.
 * @param run The run asked about.
 * @param views What the engine knows of when each task was filed, by task id.
 */
export const runStartedAt = (run: Run, views: ReadonlyMap<string, Filed>) =>
  firstFiledAt(run, views) ?? (hasStarted(run) ? run.createdAt : null);

const between = (from: string | null, to: string | null) => (from && to ? Math.max(0, Date.parse(to) - Date.parse(from)) : null);

/**
 * How long a task that ended ran: each turn's first spawn to its last end, summed — one turn, for a task not held open. Null where a turn
 * that spawned has no end on the record, or where nothing spawned.
 */
function ranOf(attempts: readonly AttemptClock[]) {
  const turns = new Map<number, AttemptClock[]>();
  for (const a of attempts) turns.set(a.turn ?? 0, [...(turns.get(a.turn ?? 0) ?? []), a]);
  let ms = 0;
  let spawned = false;
  for (const turn of turns.values()) {
    const from = turn.find((a) => a.spawnedAt)?.spawnedAt ?? null;
    if (!from) continue;
    const ran = between(from, turn.at(-1)?.endedAt ?? null);
    if (ran === null) return null;
    ms += ran;
    spawned = true;
  }
  return spawned ? ms : null;
}

/** When the task `view` is of was filed, as the view says (`State.filedAt`); null with no view, or one that says no filing. */
const filedOf = (view: TaskClock | undefined) => view?.state.filedAt ?? null;

/** One task on the clock (`TaskSpan`), off the engine's view of it, which says when it was filed (`filedOf`). */
function spanOf(taskId: string, view: TaskClock | undefined) {
  const filedAt = filedOf(view);
  const attempts = view?.state.attempts ?? [];
  const settled = view?.state.settled ?? null;
  const spawnedAt = attempts.find((a) => a.spawnedAt)?.spawnedAt ?? null;
  const at: TaskSpan['at'] =
    !view || (!attempts.length && !view.state.brief)
      ? 'unknown'
      : settled
        ? spawnedAt
          ? 'ended'
          : 'unspawned'
        : !attempts.length
          ? 'queued'
          : signedAndHeld(view)
            ? 'ended'
            : spawnedAt
              ? 'running'
              : 'starting';
  const endedAt = at === 'ended' ? (attempts.at(-1)?.endedAt ?? null) : null;
  const queuedMs = between(filedAt, spawnedAt);
  const ranMs = at === 'ended' ? ranOf(attempts) : null;
  const queued =
    at === 'unknown'
      ? 'not on the record'
      : at === 'queued'
        ? 'waiting for a slot'
        : at === 'starting'
          ? 'not spawned yet'
          : at === 'unspawned'
            ? 'never spawned'
            : queuedMs === null
              ? 'not known'
              : durationWord(queuedMs);
  const ran =
    at === 'unknown'
      ? 'not on the record'
      : at === 'running'
        ? STILL_RUNNING
        : !spawnedAt
          ? '—'
          : ranMs === null
            ? 'not known'
            : durationWord(ranMs);
  return { taskId, at, filedAt, spawnedAt, endedAt, attempts: attempts.length, queuedMs, ranMs, queued, ran };
}

/**
 * Several tasks' time together (`TimelineTotal`) — the run's with its wait for a run slot, when the cap held it, counted as queued. Each
 * time in words is the sum of the times known, then what it leaves out, and `—` rather than a sum of none, which would read as nothing
 * spent.
 */
function totalOf(loop: string | null, round: number | null, spans: readonly TaskSpan[], slot: SlotWait | null = null) {
  const inFlight = spans.filter((s) => s.at === 'queued' || s.at === 'starting' || s.at === 'running');
  const queuedMs = spans.reduce((n, s) => n + (s.queuedMs ?? 0), slot?.ms ?? 0);
  const ranMs = spans.reduce((n, s) => n + (s.ranMs ?? 0), 0);
  const waiting = spans.filter((s) => s.at === 'queued' || s.at === 'starting').length + (slot?.queued === 'still waiting' ? 1 : 0);
  const queueUnknown = spans.filter((s) => s.queued === 'not known' || s.at === 'unknown').length + (slot?.queued === 'not known' ? 1 : 0);
  const running = spans.filter((s) => s.at === 'running').length;
  const ranUnknown = spans.filter((s) => s.ran === 'not known' || s.at === 'unknown').length;
  const firsts = spans.map((s) => s.filedAt);
  const filed = firsts.filter((at): at is string => at !== null);
  const lasts = spans.map((s) => s.endedAt).filter((at): at is string => at !== null);
  const wallMs =
    inFlight.length ||
    !spans.length ||
    firsts.some((at) => at === null) ||
    spans.some((s) => s.at === 'unknown' || (s.at === 'ended' && !s.endedAt)) ||
    !lasts.length
      ? null
      : between(filed.sort()[0] ?? null, lasts.sort().at(-1) ?? null);
  const said = (known: number, ms: number, pending: [number, string], unknown: number) =>
    [
      known ? durationWord(ms) : '',
      pending[0] ? `${pending[0]} ${pending[1]}` : '',
      unknown ? (known || pending[0] ? `${unknown} not known` : 'not known') : '',
    ]
      .filter(Boolean)
      .join(', ') || '—';
  return {
    loop,
    round,
    tasks: spans.length,
    inFlight: inFlight.length,
    queuedMs,
    ranMs,
    wallMs,
    queued: said(
      spans.filter((s) => s.queuedMs !== null).length + (slot?.ms != null ? 1 : 0),
      queuedMs,
      [waiting, 'waiting'],
      queueUnknown,
    ),
    ran: said(spans.filter((s) => s.ranMs !== null).length, ranMs, [running, 'still running'], ranUnknown),
    wall: wallMs !== null ? durationWord(wallMs) : inFlight.length ? 'still going' : 'not known',
  };
}
