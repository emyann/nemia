/**
 * The step across runs: the decisions that read several runs at once, run on its own trigger over the working set
 * (`working-set.verb.ts`) and never over the store's runs. A key that names no run wakes it, and so does a reconcile that filed,
 * finished, started or changed whether a run is in flight (`Reconciled.signal`), and the daemon's backstop. In this order: a take-over's
 * pause lifted where its command runs no more; the ceilings written; the waiting runs — those with nothing filed that no one called off —
 * judged oldest first under the cap on runs in flight (`waitingJudged`); each assignee that no longer stands ended; the inbox's clashes
 * and waits; the approved proposals acted on (`ProposalsAct`); one queued card started while a slot is free and the store is not paused,
 * else one schedule's due fire (`startDue`); the tasks of runs `nemia delete runs` removed forgotten (`finishForgetting`); the feed
 * written for the runs reconciled since it was last (`emitFeed`); and each finished run owed nothing more taken out of the working set
 * with its row closed (`leavesWorkingSet`). It reads the runs of the working set, and any other run by its id: it grows with the
 * runs not finished, not with the runs there are. A verb, reaching the runtime through the client (`runtime-client.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { over, tried, type Engine, type TaskView } from '../runtime-client.ts';
import type { QueueStarted } from '../inbox/index.ts';
import { Informer } from '../rest/informer.verb.ts';
import type { RunStatusWord } from 'objects';
import { RUN_PHASE_IN_PLAY, type RunPhase } from '../phase/phase.ts';
import { judgedNow } from '../summary/summary.verb.ts';
import { admissionOrder, slotFree } from '../cap/cap.ts';
import { passRead } from '../cap/cap.verb.ts';
import { passRevisions } from '../revisions/pin.verb.ts';
import { liftLapsedPause, readPause, readResumed } from '../pause/pause.store.ts';
import { finishingAmong, parkedAmong, type Pause } from '../pause/pause.ts';
import type { Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { stepsAmong } from '../steps/steps.verb.ts';
import type { StepSpec } from '../workflow.ts';
import { hasStarted } from '../wait/wait.ts';
import { ceilings, identify, recordCeilings } from '../daemon/daemon.store.ts';
import { setting, StoreConfig } from '../config/config.store.ts';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import type { FeedClashes, FeedConflicts, FeedMissing, FeedNemia, FeedReadiness, FeedWaits } from '../feed/index.ts';
import { emitFeed } from '../feed/feed.verb.ts';
import type { UngrantedRecord } from '../role/ungranted.model.ts';
import { auditSwept } from '../audit/audit.verb.ts';
import { ungrantedOf, ungrantedSwept } from '../role/ungranted.verb.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { addsMissingNow } from '../library/library.verb.ts';
import { passStanding, standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { atRestSwept, passParents } from '../views/views.verb.ts';
import { releasedThrough, type RunReleased } from '../inbox/card-look.verb.ts';
import { inboxNow, passCards, startQueued, type PassCards } from '../inbox/inbox.verb.ts';
import { nextFire, startDue } from '../factory/schedule/schedule.verb.ts';
import type { ScheduleStarted } from '../factory/schedule/schedule.ts';
import { noteSeen, within, withinEffect } from '../meter/tally.store.ts';
import { heldRead } from '../list/list.verb.ts';
import { finishForgetting, type ForgettingLine } from '../forget/forgetting/forgetting.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { ProposalsAct } from '../apply/act.verb.ts';
import type { RunState } from '../apply/apply.ts';
import { runStatusesHeld } from '../run-status/run-status.store.ts';
import { freeable } from '../forget/prune/prune.ts';
import { judged, judgingOf, kept, observed } from './reconcile.verb.ts';
import { leavesWorkingSet, openRuns, dropped, type WorkingSet } from './working-set.verb.ts';
import type { PauseStanding } from '../pause/pause.ts';

/**
 * Each templated factory's `ConflictsPending` condition as `reconcileFactory` last wrote it, read through the Factory door for the tick's
 * pass, which hands it to the feed (`emitFeed`, `conflictLines`): whether it is `True`, and its message. A factory whose file does not
 * read, that has no status yet, or whose status says no such condition is left out: nothing read, nothing said.
 */
export const conflictsNow = () =>
  Effect.gen(function* () {
    const listed = yield* (yield* FactoryDoor).factories.listed();
    return listed.flatMap((l) => {
      if ('error' in l) return [];
      const c = l.status?.conditions.find((condition) => condition.type === 'ConflictsPending');
      return c === undefined ? [] : [{ factory: l.name, pending: c.status === 'True', message: c.message }];
    });
  });

/** What a store step is handed from outside: where a queued card with no repository of its own starts, and what the feed says beside it. */
export type StoreStepOptions = {
  repo: string;
  verify: boolean;
  readiness?: () => FeedReadiness | undefined;
  nemia?: () => FeedNemia | undefined;
};

/** What a store step did: what it did with the queue and the schedules, the forgotten tasks, why the feed was not written, the pause. */
export type StoreStepped = {
  queue?: QueueStarted;
  scheduled?: ScheduleStarted;
  forgetting?: ForgettingLine[];
  feedError?: string;
  pause?: PauseStanding;
  /**
   * The first moment only the clock changes what this step decides, in milliseconds since the epoch: an assignee coming back to the person,
   * a pause's timeout, a schedule's next fire. Absent where none stands: a write wakes the step, or the backstop.
   */
  wakeAt?: number;
};

/**
 * Lifts a take-over's pause whose process the process table says is gone (`liftLapsedPause`), so a `nemia service restart` killed while
 * it waits never leaves the store paused past the next step, and says so in the daemon's log: the feed reads the lift off the file's
 * absence as any resume. A person's pause, which names no process, is never lifted here.
 */
const liftedLapsed = Effect.fnUntraced(function* () {
  const home = yield* StoreRoot;
  const lifted = yield* tried(() => liftLapsedPause(home, identify));
  if (lifted)
    yield* Effect.logWarning(
      `the store's pause put by ${lifted.pause.by || 'a take-over'} is lifted: its command, pid ${lifted.heldBy.pid}, runs no more, so the store is resumed (nemia pause puts one again)`,
    );
});

/** Each session of `runs` the pause has parked (`parkedAmong`), read off the views the runtime reported. */
const parkedReported = (runs: readonly Run[], views: readonly TaskView[]) => {
  const reported = new Map(views.map((v) => [v.id, v]));
  return parkedAmong(runs, (taskId) => reported.get(taskId));
};

/** Each task of `runs` still finishing under the pause (`finishingAmong`), read off the views the runtime reported. */
const finishingReported = (runs: readonly Run[], views: readonly TaskView[], among: ReadonlyMap<string, readonly StepSpec[]>) => {
  const reported = new Map(views.map((v) => [v.id, v]));
  return finishingAmong(
    runs,
    (taskId) => reported.get(taskId),
    (run) => among.get(run.id) ?? [],
  );
};

/** Each word a pass judges a run with (`RunStatusWord`), as the phase a card's state reads. */
const STATUS_PHASE: Readonly<Record<RunStatusWord, RunPhase>> = {
  running: 'running',
  succeeded: 'succeeded',
  failed: 'failed',
  cancelled: 'cancelled',
  'awaiting approval': 'waiting',
  waiting: 'waiting',
};

/**
 * A run's phase as its word says it (`Assessment.status`), as a card's state reads it: `awaiting approval` waits on a person as
 * `waiting` does. Undefined for a run not judged.
 */
const phaseOfStatus = (status: RunStatusWord | undefined) =>
  (status === undefined ? undefined : STATUS_PHASE[status]) satisfies RunPhase | undefined;

/**
 * What the inbox owes the feed (`inboxNow`): its cards' clashes and their stalled waits, each run's wait read through `released` and its
 * phase as the working set judged it; none of either where the inbox does not read.
 */
const inboxOfStep = (entries: PassRead, ws: WorkingSet, released: RunReleased) =>
  (Exit.isSuccess(entries)
    ? inboxNow(entries.value, openRuns(ws), released, (id) => phaseOfStatus(ws.advanced.get(id)?.status), ws.cardRuns)
    : Effect.failCause(entries.cause)
  ).pipe(
    Effect.map(({ clashes, stalled }) => ({ clashes, waits: stalled }) satisfies { clashes?: FeedClashes; waits?: FeedWaits }),
    Effect.orElseSucceed(() => ({}) satisfies { clashes?: FeedClashes; waits?: FeedWaits }),
  );

/** What the pass's one read of the inbox's entries came to (`passCards`). */
type PassRead = Exit.Exit<PassCards, Effect.Error<ReturnType<typeof passCards>>>;

/** The queue's next card started over the entries the pass read; the pass's failed read is the start's failure. */
const queueStarted = (entries: PassRead, ...given: Parameters<typeof startQueued> extends [unknown, ...infer R] ? R : never) =>
  Exit.isSuccess(entries) ? startQueued(entries.value, ...given) : Effect.failCause(entries.cause);

/**
 * End each assignee that no longer stands: every run of the working set that someone has in hand is judged as the list judges it
 * (`judgedNow`), so the step ends one exactly when a read stops serving it (`assigneeStandingOf`) — `lapsed` while the run is in play, an
 * ask having waited past its time, and `ended` once it is over. Only the assignee this read saw is ended (`assignees.end`), so one given
 * back and put again since stays; and the words for the feed say the end at once (`assigneeOnce`). Level-triggered: a run not ended is
 * read again on the next step. A run left unjudged is left as it is. Answers the earliest moment an assignee that stands comes back to
 * the person (`comesBackAt`), which only the clock brings; null where none is timed.
 */
const assigneesEnded = Effect.fnUntraced(function* (e: Engine, home: string, ws: WorkingSet) {
  const held = [...ws.advanced.values()].flatMap(({ run }) => (run.assignee ? [run] : []));
  let back: number | null = null;
  if (!held.length) return back;
  const door = yield* RunDoor;
  for (const summary of yield* judgedNow(e, home, held, () => openRuns(ws))) {
    const run = held.find((r) => r.id === summary.id);
    const done = ws.advanced.get(summary.id);
    if (summary.assignee?.comesBackAt) {
      const at = Date.parse(summary.assignee.comesBackAt);
      if (Number.isFinite(at) && (back === null || at < back)) back = at;
    }
    if (!run?.assignee || !done || summary.unreadable !== null || summary.assignee !== null) continue;
    const how = RUN_PHASE_IN_PLAY[summary.phase] ? ('lapsed' as const) : ('ended' as const);
    if (!(yield* door.assignees.end(RunId.read(run.id), run.assignee.at, how))) continue;
    const { assignee: _, ...words } = done.feed;
    const ended = { ...done, feed: { ...words, unassigned: { since: run.assignee.at, how } } };
    ws.advanced.set(run.id, ended);
    ws.reconciled.set(run.id, ended);
    ws.reported.set(run.id, ended);
  }
  return back;
});

/**
 * Each run with nothing filed that no one called off judged, oldest first (`admissionOrder`), against the runs in flight so far under the
 * cap `cap`: those the working set judged in flight and those it left unjudged, and each waiting run once it filed or went unjudged.
 * Answers the runs in flight at the end.
 */
const waitingJudged = Effect.fn('waitingJudged')(function* (
  e: Engine,
  ws: WorkingSet,
  judging: ReturnType<typeof judgingOf>,
  pass: ReturnType<typeof passRead>,
  cap: number,
) {
  let counted = [...ws.advanced.values()].filter((a) => a.inFlight).length + ws.unjudged.size;
  const waiting = admissionOrder(openRuns(ws).filter((r) => !hasStarted(r) && r.cancelledAt === undefined));
  for (const run of waiting) {
    const advanced = yield* judged(e, judging, pass, run, { inFlight: counted, cap });
    if (!advanced || advanced.inFlight) counted++;
  }
  return { counted, waiting };
});

/**
 * A run's state as the proposals pass reads it: its latest judgement in the working set; a run the store holds that the daemon does not
 * (one finished and left) as its observed status says it ended; one the store does not hold, `gone`.
 */
const stateReader = (ws: WorkingSet, home: string) => (id: string) =>
  Effect.gen(function* () {
    const judgedAs = ws.advanced.get(id)?.status;
    if (judgedAs !== undefined) return judgedAs satisfies RunState;
    if (ws.runs.has(id)) return undefined;
    const rid = yield* Effect.try({ try: () => RunId.read(id), catch: () => undefined }).pipe(Effect.orElseSucceed(() => undefined));
    if (rid === undefined || !(yield* (yield* RunDoor).runs.exists(rid))) return 'gone' satisfies RunState;
    const outcome = (yield* runStatusesHeld([id])).get(id)?.record.status.outcome;
    return outcome === 'succeeded' || outcome === 'failed' || outcome === 'cancelled' ? (outcome satisfies RunState) : undefined;
  }).pipe(
    Effect.provideService(StoreRoot, home),
    Effect.orElseSucceed(() => undefined),
  );

/**
 * Under `WF_VERIFY_REST`, the rows' `open` column compared with their statuses: a run whose status is not finished
 * (no outcome written, or one still running) must be open (no record is decoded). A run that finished keeps its flag until it leaves
 * the working set, and one may still have a stale status for a moment after a retry, so an open flag on a finished run is no difference.
 * Dies naming the runs on a difference: a write that named a run without opening it would leave the run unreconciled for good.
 */
const marksVerified = Effect.fnUntraced(function* () {
  const door = (yield* RunDoor).runs;
  const ids = yield* door.ids();
  const marked = new Set(yield* door.opened());
  const held = yield* runStatusesHeld(ids);
  const finished = (id: string) => {
    const outcome = held.get(id)?.record.status.outcome;
    if (outcome !== undefined && outcome !== null) return true;
    return false;
  };
  const unmarked = ids.filter((id) => !marked.has(id) && !finished(id));
  if (unmarked.length === 0) return;
  return yield* Effect.die(
    new Error(
      `the open runs differ from the statuses: ${unmarked.length} unfinished run(s) are not open (${unmarked.slice(0, 5).join(', ')}): a write that names a run must open its row through the Run door (src/runs/rows.store.ts, runPut)`,
    ),
  );
});

/** Where the pause says it was lifted by hand and by whom, as `emitFeed` takes it: none where it was not. */
const resumedOf = (home: string) => {
  const resumed = readResumed(home);
  return resumed === undefined ? {} : { resumed };
};

/** The store's readiness as `emitFeed` takes it: none where the daemon has read none. */
const readOf = (readiness: FeedReadiness | undefined) => (readiness === undefined ? {} : { readiness });

/** Whether her session runs an older definition as `emitFeed` takes it: none where the daemon has read none. */
const nemiaOf = (nemia: FeedNemia | undefined) => (nemia === undefined ? {} : { nemia });

/**
 * Why the feed could not be written with what the runs reconciled since it was last written (`emitFeed`), the store's pause it read
 * (`pause`), each factory's conflicts, its library adds gone missing, each card the triggers of its factory clash on, the calls no role
 * granted, the store's readiness and whether her session runs an older definition — each undefined where it was not read, and nothing is
 * said of it — or undefined once it was written: never the pass's failure. The runs it said are forgotten, and so are the runs the feed
 * names removed; where the feed was not written they are kept for the next step.
 */
const feedErrorOf = (
  home: string,
  ws: WorkingSet,
  pause: Pause | null,
  extras: {
    ungranted: readonly UngrantedRecord[] | undefined;
    conflicts: FeedConflicts | undefined;
    missing: FeedMissing | undefined;
    readiness: (() => FeedReadiness | undefined) | undefined;
    nemia: (() => FeedNemia | undefined) | undefined;
    clashes?: FeedClashes | undefined;
    waits?: FeedWaits | undefined;
  },
) =>
  Effect.exit(
    emitFeed(new Map([...ws.reconciled].map(([id, advanced]) => [id, advanced.feed] as const)), {
      gone: new Set(ws.gone),
      pause,
      ...resumedOf(home),
      ...(extras.conflicts === undefined ? {} : { conflicts: extras.conflicts }),
      ...(extras.missing === undefined ? {} : { missing: extras.missing }),
      ...(extras.clashes === undefined ? {} : { clashes: extras.clashes }),
      ...(extras.waits === undefined ? {} : { waits: extras.waits }),
      ...(extras.ungranted === undefined ? {} : { ungranted: extras.ungranted }),
      ...readOf(extras.readiness?.()),
      ...nemiaOf(extras.nemia?.()),
    }),
  ).pipe(
    Effect.map((written) => {
      if (Exit.isSuccess(written)) {
        ws.reconciled.clear();
        ws.gone.clear();
        return undefined;
      }
      return `the feed (${keyspaceFile(home)}) was not written on this pass: ${(Cause.squash(written.cause) as Error).message}`;
    }),
  );

/**
 * Whether a worktree of `run` is still on disk: a step's workspace in the run's folder of worktrees. What a session wrote beside it in
 * that folder is no worktree: nothing sweeps it, so it holds no run.
 */
const worktreeStands = (home: string, run: Run) => {
  const within = path.join(home, 'worktrees', run.id) + path.sep;
  return Object.values(run.steps).some((s) => s.workspace?.startsWith(within) && fs.existsSync(s.workspace));
};

/**
 * Each run of the working set that is finished and owed nothing more taken out of it, its row closed while the stamp its record was
 * read at still holds (`leavesWorkingSet`): its status written, its worktrees freed
 * or kept (`WF_KEEP_WORKTREES`) or not the sweep's to free, and its last words said on the feed. Where nothing sweeps (the working set
 * has no `finished` hub) no worktree is owed. A write that named the run since leaves the
 * mark open, and the run is reconciled again on that write's account.
 * @param ws The working set.
 * @param feedSaid Whether the feed has said the last words of every run reconciled.
 */
const leaving = Effect.fnUntraced(function* (ws: WorkingSet, feedSaid: boolean) {
  if (ws.finishing.size === 0) return;
  const home = yield* StoreRoot;
  const keeps = yield* setting('keepWorktrees');
  const door = (yield* RunDoor).runs;
  const swept = ws.finished !== undefined;
  for (const id of ws.finishing) {
    const run = ws.runs.get(id);
    const advanced = ws.advanced.get(id);
    const stamp = ws.stamps.get(id);
    if (!run || !advanced || stamp === undefined) continue;
    const freeing = freeable([{ run, status: advanced.status, feed: advanced.feed }]).includes(id);
    const leaves = leavesWorkingSet({
      finished: true,
      statusSettled: true,
      worktreeSettled: !swept || keeps || !freeing || !worktreeStands(home, run),
      feedSaid,
    });
    if (leaves && (yield* door.close(RunId.read(id), stamp))) dropped(ws, id, false);
  }
});

/** The earliest of some moments, or null where there are none. */
const earliest = (moments: ReadonlyArray<number | null>) =>
  moments.reduce<number | null>((soonest, at) => (at === null || (soonest !== null && soonest <= at) ? soonest : at), null);

/**
 * When the store's pause times out, in milliseconds since the epoch: where it holds a timeout the sessions' drain follows
 * (`drainFromPause`), null otherwise.
 * @param pause The store's pause, or null where it is not paused.
 */
const pauseEnds = (pause: Pause | null) => {
  if (pause?.timeoutMs === undefined) return null;
  const at = Date.parse(pause.at);
  return Number.isFinite(at) ? at + pause.timeoutMs : null;
};

/**
 * One step across the runs of the working set `ws`, over the engine `e`: what the module's doc says, in its order.
 * @param e The engine the runs are judged through.
 * @param ws The working set: every run not finished, with the judgement of it last made.
 * @param options Where a queued card starts, whether the informer verifies, and what the feed says beside the runs.
 */
export const storeStep = Effect.fn('storeStep')(function* (
  e: Engine,
  ws: WorkingSet,
  { repo, verify, readiness, nemia }: StoreStepOptions,
) {
  const home = yield* StoreRoot;
  const config = yield* StoreConfig;
  yield* liftedLapsed();
  const ran = yield* tried(() => ceilings(config));
  yield* tried(() => within('act', () => recordCeilings(home, ran)));
  if (verify) yield* marksVerified();
  const runs = openRuns(ws);
  noteSeen({ runs: runs.length });
  const pause = yield* tried(() => readPause(home));
  const conflicts = yield* conflictsNow().pipe(Effect.orElseSucceed(() => undefined));
  const missing = yield* addsMissingNow(home).pipe(Effect.orElseSucceed(() => undefined));
  yield* withinEffect('act', ungrantedSwept(new Date())).pipe(Effect.orElseSucceed(() => 0));
  yield* withinEffect('act', auditSwept(new Date())).pipe(Effect.orElseSucceed(() => 0));
  const ungranted = yield* ungrantedOf.pipe(Effect.orElseSucceed(() => undefined));
  const judging = judgingOf();
  const standing = ws.stood ?? (yield* passStanding(runs, ws.standing));
  ws.stood = undefined;
  const read = passRead(home, e, runs, config, standing, yield* passRevisions(), ws.rest);
  const { counted, waiting } = yield* waitingJudged(e, ws, judging, read, ran.runs);
  kept(ws, judging);
  if (waiting.length > 0) yield* observed(e, ws, waiting, judging, verify);
  const released = releasedThrough(e, passParents(ws.rest, config.verifyRest));
  const assigneeBack = yield* withinEffect('act', assigneesEnded(e, home, ws));
  const entries = yield* Effect.exit(passCards((yield* Informer)?.cards ?? ws.cards, yield* setting('verifyRest')));
  const inbox = yield* inboxOfStep(entries, ws, released);
  yield* withinEffect('act', (yield* ProposalsAct)(stateReader(ws, home)));
  const queue =
    slotFree({ inFlight: counted, cap: ran.runs }) && !(yield* tried(() => readPause(home)))
      ? yield* withinEffect('act', queueStarted(entries, repo, runs, released, ws.cardRuns))
      : undefined;
  const scheduled =
    !(queue && 'run' in queue) && slotFree({ inFlight: counted, cap: ran.runs }) && !(yield* tried(() => readPause(home)))
      ? yield* withinEffect('act', startDue(runs))
      : undefined;
  const forgetting = yield* withinEffect('act', finishForgetting().pipe(over(e)));
  const wakeAt = earliest([assigneeBack, pauseEnds(pause), yield* nextFire(runs).pipe(Effect.orElseSucceed(() => null))]);
  yield* Effect.annotateCurrentSpan({ runs: runs.length });
  const feedError = yield* feedErrorOf(home, ws, pause, { conflicts, missing, readiness, nemia, ungranted, ...inbox });
  yield* leaving(ws, feedError === undefined);
  atRestSwept(ws.rest);
  return {
    ...(queue ? { queue } : {}),
    ...(scheduled ? { scheduled } : {}),
    ...(forgetting.length ? { forgetting } : {}),
    ...(feedError ? { feedError } : {}),
    ...(wakeAt === null ? {} : { wakeAt }),
    ...(pause
      ? {
          pause: {
            pause,
            finishing: finishingReported(runs, ws.views, yield* stepsAmong(runs)),
            parked: parkedReported(runs, ws.views),
            ...(yield* heldRead(e, runs, standingReader(yield* standingSnapshot()))),
          },
        }
      : {}),
  } satisfies StoreStepped;
});
