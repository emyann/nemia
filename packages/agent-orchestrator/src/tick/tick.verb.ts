/**
 * The tick: every run advanced once a pass, and the memo of runs at rest that answers a run whose inputs did not change without a read of
 * the engine (`RestMemo`, `advanceResting`). This is the whole daemon. A verb, reaching the runtime through the client
 * (`runtime-client.ts`): an Effect program that requires the engine as a service (`tickRun`, over `EngineService`), run by a caller
 * with `runWith`.
 */
import os from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { Cause, Data, Effect, Exit } from 'effect';
import {
  EngineService,
  asked,
  over,
  refusedText,
  tried,
  unreadableJournal,
  type Engine,
  type RefusedMove,
  type TaskView,
} from '../runtime-client.ts';
import type { QueueStarted } from '../inbox/index.ts';
import type { RunStatusWord } from 'objects';
import { RUN_PHASE_IN_PLAY, type RunPhase } from '../phase/phase.ts';
import { judgedNow } from '../summary/summary.verb.ts';
import { tipsSeen } from '../branches/index.ts';
import { admissionOrder, slotFree, type RunSlot } from '../cap/cap.ts';
import { passRead, type PassRead } from '../cap/cap.verb.ts';
import { passRevisions } from '../revisions/pin.verb.ts';
import { DRAIN_OF, pauseModeOf } from '../pause-machine/pause-machine.ts';
import { liftLapsedPause, readPause, readResumed } from '../pause/pause.store.ts';
import { finishingAmong, parkedAmong, type Pause, type PauseStanding } from '../pause/pause.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { unloadedFolder } from '../steps/steps.ts';
import { stepsAmong } from '../steps/steps.verb.ts';
import type { StepSpec } from '../workflow.ts';
import { hasStarted } from '../wait/wait.ts';
import { ceilings, identify, recordCeilings, recordPassCost, recordRecentPass } from '../daemon/daemon.store.ts';
import { type Settings, setting, StoreConfig } from '../config/config.store.ts';
import { feedFile } from '../feed/feed.store.ts';
import type { FeedClashes, FeedConflicts, FeedMissing, FeedNemia, FeedReadiness, FeedWaits } from '../feed/index.ts';
import { emitFeed } from '../feed/feed.verb.ts';
import type { UngrantedRecord } from '../role/ungranted.model.ts';
import { auditSwept } from '../audit/audit.verb.ts';
import { ungrantedOf, ungrantedSwept } from '../role/ungranted.verb.ts';
import { levelsNow } from '../level/levels.verb.ts';
import { conflictsNow } from '../factory/applied/applied.verb.ts';
import { addsMissingNow } from '../library/library.verb.ts';
import type { FactoryLevel } from '../level/level.ts';
import {
  freshStandingMemo,
  headsFor,
  passStanding,
  standingReader,
  standingSnapshot,
  type StandingMemo,
} from '../standing/standing.verb.ts';
import { informedJudgements, Informer, informerFilling, type InformerMemo, informerReadNow, passStarted } from '../rest/informer.verb.ts';
import { judgementOfRead, type ProgramsHeld, sameJudgement } from '../summary/judgement.verb.ts';
import type { RunRead } from './told.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { runStatusesObserved } from '../run-status/run-status.verb.ts';
import { followedFeed } from '../rest/rest.verb.ts';
import { passParents, reportedEngine } from '../views/views.verb.ts';
import { inboxNow, releasedThrough, startQueued, type RunReleased } from '../inbox/inbox.verb.ts';
import { startDue } from '../factory/schedule/schedule.verb.ts';
import type { ScheduleStarted } from '../factory/schedule/schedule.ts';
import { countRested, meteredPass, noteSeen, within, withinEffect } from '../meter/tally.store.ts';
import { RECENT_KEPT, sessionsOf, type PassCost, type Reading, type RecentPass } from '../meter/index.ts';
import { keepSeries } from '../series/series.store.ts';
import { advancePass, type Advanced } from './advance.verb.ts';
import { heldRead } from '../list/list.verb.ts';
import { finishForgetting, type ForgettingLine } from '../forget/forgetting/forgetting.verb.ts';
import type { DiskReading } from '../disk/disk.ts';
import { costOf, ioOf, meteredEngine, recordPassMetrics, recordStepMetrics, talliedIn } from '../meter/meter.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { ProposalsAct } from '../apply/act.verb.ts';

/**
 * One pass: every run advanced, in the store's order, and what the pass did with the queue of inbox cards and with the factories'
 * schedules, when it did anything (`startQueued`, `startDue`).
 */
export type Pass = {
  runs: Advanced[];
  queue?: QueueStarted;
  /** What the pass did with the factories' schedules, when one was due and the queue started no run (`startDue`). */
  scheduled?: ScheduleStarted;
  /**
   * Why the feed could not be written on this pass (`emitFeed`), when it could not: the pass itself went on, since nothing reads the feed
   * to decide.
   */
  feedError?: string;
  /**
   * What the pass cost, phase by phase (`PassCost`), as written to the store for `nemia up --stats` and the api (`recordPassCost`) — its
   * `overheadMs` here with that write in it, which the file cannot hold of itself.
   */
  cost?: PassCost;
  /**
   * The moves the runtime's lifecycle had no edge for on this pass (`TickReport.refused`): each task stalls, asked again every pass, until
   * what it sees changes or the machine gains the edge. Absent when there were none. `nemia up` says each once while it lasts
   * (`refusalLines`).
   */
  refused?: RefusedMove[];
  /**
   * Why the runtime left a task out of this pass, or skipped a feed entry, as it said it (`TickReport.unreadable`): a journal holding an
   * entry no runtime wrote, on every pass while it lasts. And each run a read of whose tasks rejected so (`unreadableJournal`), or that
   * froze no workflow and whose folder does not load (`unloadedFolder`): it is left out of `runs` and of the feed, judged on no pass until
   * the journal reads or the folder loads, and counted in flight, while every other run advances; its line carries the runtime's words,
   * said once, or the refusal's. Absent when there were none. `nemia up` says each once while it lasts.
   */
  unreadable?: string[];
  /**
   * Why the runtime could not read a harness on this pass, as it said it (`TickReport.unobserved`): on every pass while it lasts, the
   * names that harness was to find neither there nor gone. Absent when every harness read. `nemia up` says each once while it lasts.
   */
  unobserved?: string[];
  /**
   * What the runtime's pass moved, read off its report (`TickReport`): the actions it took that did something (`actions`) and the tasks it
   * reported admitted and not yet started, less those whose move it refused (`admitted`). Absent when both are none. The run controller
   * reads it to pass again at once (`passMoved`).
   */
  runtime?: { actions: number; admitted: number };
  /**
   * What the pass forgot of the tasks of runs `nemia delete runs` removed while one waited, or what refused it
   * (`finishForgetting`): a line a run.
   * Absent when there was nothing to say. `nemia up` says each once while it lasts.
   */
  forgetting?: ForgettingLine[];
  /**
   * The store's pause as the pass read it (`readPause`), while one stands; each task still finishing under it, read off the views the
   * runtime reported on this pass (`finishingOf`); and each check it holds (`heldRead`): the
   * pass admitted no queued task and started no queued card, and filed nothing new of any run (`assess`). Absent while the store is not
   * paused.
   */
  pause?: PauseStanding;
};

/**
 * What a daemon says of a pass's refused moves, and what it has then said: a refusal it said on an earlier pass and that is still refused
 * is not said again, one that cleared is forgotten, so it is said again if it comes back. `said` holds the refusals of the last pass alone,
 * by task, state and event: a daemon that restarts says every refusal still standing once more, since what it printed before is on a
 * terminal that may be gone. Nothing is decided on it: this is only what has been printed, as `nemia up`'s queue and feed failures are.
 * @param refused The moves the pass refused.
 * @param said The refusals the last pass said, by task, state and event.
 */
export function refusalLines(refused: readonly RefusedMove[], said: ReadonlySet<string>) {
  const now = new Set<string>();
  const lines: string[] = [];
  for (const m of refused) {
    const key = `${m.taskId}\t${m.state}\t${m.event}`;
    if (!said.has(key) && !now.has(key)) lines.push(refusedText(m));
    now.add(key);
  }
  return { lines, said: now };
}

/** What the runtime's own pass reported (`Engine`'s `tick`). */
type TickReport = Effect.Success<ReturnType<Engine['tick']>>;

/**
 * What a pass is handed: where a queued card with no repository of its own is started, the memo it answers from, and whether it verifies.
 */
type PassOptions = {
  repo: string;
  memo: RestMemo;
  verify: boolean;
  readiness?: () => FeedReadiness | undefined;
  nemia?: () => FeedNemia | undefined;
};

/**
 * The series kept from the ring after a pass (`keepSeries`), and the time it took, which is measuring's. A failure costs the series, never
 * the pass: it is said on stderr.
 */
const seriesKept = (home: string, ring: readonly RecentPass[], config: Settings) => {
  const t0 = performance.now();
  try {
    keepSeries(home, ring, config);
  } catch (err) {
    process.stderr.write(`nemia: the series were not kept on this pass: ${err instanceof Error ? err.message : String(err)}\n`);
  }
  return performance.now() - t0;
};

/** The machine's load over the last minute, per core it has. */
const loadNow = () => {
  const [lastMinute = 0] = os.loadavg();
  return lastMinute / os.availableParallelism();
};

/**
 * What a pass is handed from outside: where a queued card starts, the memo, whether it verifies, the quota the daemon last read, what
 * its last sweep of the store's disk read (`disk`), which the pass keeps and never measures, and the store's readiness its last sweep
 * read (`readiness`), and whether her session runs an older definition (`nemia`), whose moves the pass writes to the feed and never reads
 * itself.
 */
export type TickOptions = {
  repo?: string;
  memo?: RestMemo;
  verifyRest?: boolean;
  quota?: () => Reading | undefined;
  disk?: () => DiskReading | undefined;
  readiness?: () => FeedReadiness | undefined;
  nemia?: () => FeedNemia | undefined;
};

/**
 * Every run, advanced once, after one engine tick — then, with a run slot free, the queue's next card started. This is the whole daemon: an
 * Effect program that requires the engine as a service (`EngineService`).
 *
 * First, the engine's own tick, which admits what waits per pool under the ceiling `engine()` gave it (`WF_MAX_CONCURRENT`), the filed
 * `priority` first, and starts it on its next pass. So a task filed on this pass is admitted on the next and started on the one after,
 * and a slot freed is taken a pass after it is freed.
 *
 * Every run that has started first, which the cap on runs in flight (`WF_MAX_RUNS`) never holds: what each has in flight once its pass is
 * done is what the cap counts. Then each run with nothing filed, oldest first (`admissionOrder`), judged against the runs in flight so far
 * — and counted, once it filed, for the next (`runAdmitted`). Then, while a slot is still free (`slotFree`) — always, with no cap — one
 * queued card is started, on `repo` when its card names none: one per pass, so the next pass counts its run before another is started;
 * when the queue started no run, one due schedule's run, as a person's `nemia start --factory` is (`startDue`). Nothing is carried
 * between passes: the next one counts again.
 *
 * A run at rest — finished, every task settled, nothing due and nothing done — is answered from the memo of the passes before (`RestMemo`)
 * while none of its inputs changed, and costs no read of the engine and no git of its own: see `restMemo`.
 *
 * Metered as it goes (`meteredPass`), and its cost written down (`recordPassCost`), kept among the recent passes (`recordRecentPass`) with
 * the quota `quota` reads, the disk's reading `disk` hands and the checks the pass filed, rolled from there into the series
 * (`keepSeries`), put into the pass's metrics (`recordPassMetrics`) and returned. A pass run inside another's meter — a test that meters
 * its own — is counted as part of that one and carries no cost of its own. What each run's full pass read of its steps
 * (`Advanced`'s `facts`) goes into the steps' metrics (`recordStepMetrics`), once, on every pass.
 *
 * `memo` is the memo to answer from and keep, the engine's own by default: a fresh one each pass (`freshRestMemo`) is a daemon restarted
 * before every pass, which answers every run afresh. `verifyRest` judges every run the memo answers again as a full pass would, and dies
 * where the two differ — the tests' (`WF_VERIFY_REST=1`, `verifiesRest`), never the daemon's, since it spends all that the memo saves.
 *
 * Fails with the refusal a read threw (`Refusal`: the ceilings, `WF_VERIFY_REST`, a record); dies of anything else.
 */
export const tickRun = Effect.fn('tick')(function* ({ repo, memo, verifyRest, quota, disk, readiness, nemia }: TickOptions = {}) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const config = yield* StoreConfig;
  const options: PassOptions = {
    repo: repo ?? process.cwd(),
    memo: memo ?? restMemo(e),
    verify: verifyRest ?? (yield* setting('verifyRest')),
    ...(readiness ? { readiness } : {}),
    ...(nemia ? { nemia } : {}),
  };
  const { io0, value, ms, tallies, io1 } = yield* talliedIn(
    e,
    Effect.gen(function* () {
      const io0 = yield* ioOf(e);
      return { io0, ...(yield* meteredPass(pass(meteredEngine(e), options))), io1: yield* ioOf(e) };
    }),
  );
  yield* recordStepMetrics(value.runs.flatMap((advanced) => advanced.facts ?? []));
  if (!tallies) {
    const untallied: Pass = value;
    return untallied;
  }
  const t0 = performance.now();
  const measured = costOf(tallies, ms, io0, io1);
  const cost: PassCost = {
    ...measured,
    overheadMs: measured.overheadMs + (performance.now() - t0),
    ...(value.unobserved ? { unobserved: value.unobserved } : {}),
  };
  const written = yield* tried(() => {
    const recent = recordRecentPass(home, cost, RECENT_KEPT, { quota: quota?.(), checks: tallies.checks, disk: disk?.() });
    return recordPassCost(home, cost) + recent.ms + seriesKept(home, recent.kept, config);
  });
  yield* recordPassMetrics(cost);
  const tallied: Pass = { ...value, cost: { ...cost, overheadMs: cost.overheadMs + written } };
  return tallied;
});

/**
 * The pass `tickRun` meters: the runtime's own pass, then every run judged off the views it reported (`reportedEngine`) — a task it did not
 * report, settled or changed by this pass since, is read off the engine's record where it is settled. In this order:
 * - first, a take-over's pause whose command runs no more is lifted (`liftedLapsed`), then the sessions' drain is put as the pause
 *   stands (`drainFromPause`), both read afresh from the store and the process table.
 * - the memo is brought up to the engine's feed after the runtime's pass (`restingPass`), so what it appended on it — a settled task's
 *   `measured` — is read on this one, and what is appended after is read on the next; a run `nemia delete runs` forgot leaves the memo
 *   (`forgotten`).
 * - the runs are listed, each run the memo holds whose stamp has not moved answered with the memo's run, its record not read (`keptOf`):
 *   the one listing of the pass, handed to every run judged for the claims on a repository's checkout, and to the queue; with it, the cap's
 *   slots and the runs others wait on, each read once for the pass where a run asks (`passRead`), off where the pass read their
 *   repositories stand, one `standing` for each repository, place and base branch (`passStanding`).
 * - the ceilings the pass runs with are written (`recordCeilings`), for `nemia get runs` and `nemia decide`, which judge the cap from a
 * shell of
 *   their own; the runtime's pass admitted no queued task while the store was paused (`engine()`'s `unschedulable`).
 * - every run that has started is judged, finished ones included (`advanceResting`); then each run with nothing filed, oldest first, with
 *   its slot (`waitingJudged`); then one queued card, while a slot is free and the store is not paused, read again; else, on the same
 *   terms, one schedule's due fire (`startDue`).
 * - where the process keeps an informer (`Informer`, the api's daemon), the pass begins its number first (`passStarted`), and once every
 *   run is advanced, judges each as the api serves it and keeps it there (`informed`), so a request reads what the pass judged. The first
 *   pass runs under `informerFilling`, which holds the requests back until it ends and which it never waits on itself.
 * - and once they are judged, each run's observed status is written to the keyspace where it differs from the record
 *   (`runStatusesObserved`, `/registry/runstatus/<id>`), the record of a run no longer judged removed, so the runs' lists are served from
 *   records and their revisions move exactly when a run's status does.
 * - then the tasks of runs `nemia delete runs` removed that had not settled are forgotten (`finishForgetting`), and what it
 * says is the pass's.
 * - last, and apart, the feed is written where it changed, each factory's level in force, its conflicts pending and its library adds
 * missing among it, read beside
 * the pause (`levelsNow`, `conflictsNow`, `addsMissingNow`), and the store's readiness as the daemon's sweep last read it (`readiness`): a
 * feed that
 *   cannot be written costs the report (`feedError`), never the pass, and levels or conflicts that do not read cost their lines alone.
 *
 * A run a read of whose task journal is refused (`unreadableJournal`), or that froze no workflow and whose folder does not load
 * (`unloadedFolder`), is left unjudged, out of the feed's `removed` and counted in flight (`judged`); a pause's reads leave it out
 * (`stepsAmong`). An engine's report that carries no refusals — a test's fake — is read as having none.
 *
 * Its span says how many runs the store listed (`runs`) and how many of them were answered from memory (`rested`), which make no span of
 * their own: a pass traces what it does, as many spans over many runs at rest as over few.
 */
const passRun = Effect.fn('pass')(function* (engine: Engine, { repo, memo, verify, readiness, nemia }: PassOptions) {
  const home = yield* StoreRoot;
  const informer = yield* Informer;
  if (informer) passStarted(informer);
  yield* liftedLapsed();
  yield* drainFromPause(engine);
  const report = yield* asked('tick', engine.tick());
  noteSeen({ ...sessionsOf(report, Date.now()), load: loadNow() });
  const e = reportedEngine(engine, report.views ?? []);
  const resting = yield* restingPass(e, memo, verify);
  const config = yield* StoreConfig;
  const ran = yield* tried(() => ceilings(config));
  yield* tried(() => within('act', () => recordCeilings(home, ran)));
  const runs = yield* (yield* RunDoor).runs.list(undefined, resting && keptOf(resting));
  if (resting) forgotten(memo, runs);
  noteSeen({ runs: runs.length });
  const pause = yield* tried(() => readPause(home));
  const levels = yield* levelsNow().pipe(Effect.orElseSucceed(() => undefined));
  const conflicts = yield* conflictsNow().pipe(Effect.orElseSucceed(() => undefined));
  const missing = yield* addsMissingNow(home).pipe(Effect.orElseSucceed(() => undefined));
  yield* withinEffect('act', ungrantedSwept(new Date())).pipe(Effect.orElseSucceed(() => 0));
  yield* withinEffect('act', auditSwept(new Date())).pipe(Effect.orElseSucceed(() => 0));
  const ungranted = yield* ungrantedOf.pipe(
    Effect.map((kept) => kept.map((one) => one.record)),
    Effect.orElseSucceed(() => undefined),
  );
  const judging = judgingOf(informer);
  const standing = yield* passStanding(runs, memo.standing);
  const read: PassRead = passRead(home, e, runs, config, standing, yield* passRevisions());
  for (const run of runs.filter(hasStarted)) yield* judged(e, judging, read, run, resting);
  const counted = yield* waitingJudged(e, judging, read, resting, ran.runs);
  const released = releasedThrough(e, passParents());
  yield* withinEffect('act', assigneesEnded(e, home, judging));
  const inbox = yield* inboxOfPass(runs, released, judging);
  if (informer) {
    const judged = yield* informed(e, informer, runs, judging, verify);
    yield* runStatusesObserved(e, informer, runs, judged.runs, Date.now()).pipe(
      Effect.catchCause((cause) => Effect.logWarning(`the runs' observed status was not recorded on this pass: ${Cause.pretty(cause)}`)),
    );
  }
  yield* withinEffect('act', (yield* ProposalsAct)(runs, judging.done));
  const queue =
    slotFree({ inFlight: counted, cap: ran.runs }) && !(yield* tried(() => readPause(home)))
      ? yield* withinEffect('act', startQueued(repo, runs, released))
      : undefined;
  const scheduled =
    !(queue && 'run' in queue) && slotFree({ inFlight: counted, cap: ran.runs }) && !(yield* tried(() => readPause(home)))
      ? yield* withinEffect('act', startDue(runs))
      : undefined;
  const forgetting = yield* withinEffect('act', finishForgetting().pipe(over(e)));
  yield* Effect.annotateCurrentSpan({ runs: runs.length, rested: resting?.rested ?? 0 });
  return {
    ...passOf(
      report,
      runs,
      judging,
      queue,
      yield* feedErrorOf(home, runs, judging, pause, { levels, conflicts, missing, readiness, nemia, ungranted, ...inbox }),
    ),
    ...(scheduled ? { scheduled } : {}),
    ...(forgetting.length ? { forgetting } : {}),
    ...(pause
      ? {
          pause: {
            pause,
            finishing: finishingReported(runs, report.views ?? [], yield* stepsAmong(runs)),
            parked: parkedReported(runs, report.views ?? []),
            ...(yield* heldRead(e, runs, standingReader(standing))),
          },
        }
      : {}),
  };
});

/** `passRun` under `informerFilling` where the process keeps an informer: the first pass holds the requests' reads back until it ends. */
const pass = (engine: Engine, options: PassOptions) =>
  Effect.flatMap(Informer, (informer) => (informer ? informerFilling(informer, passRun(engine, options)) : passRun(engine, options)));

/**
 * Lifts a take-over's pause whose process the process table says is gone (`liftLapsedPause`), so a `nemia service restart` killed while
 * it waits never leaves the store paused past the next pass, and says so in the daemon's log: the feed reads the lift off the file's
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

/**
 * The sessions' drain as the store's pause says it, put again on each pass before the engine's tick, so a pause put or lifted by any hand
 * — or a daemon restarted under one — is honoured by the next pass: a pause with a timeout puts the drain at that timeout, which the
 * runtime keeps as it stands when the timeout is the same; no pause lifts it; a pause with no timeout — the take-over's own, or one put
 * before the timeout was written — leaves it as it stands. An engine with no such verb (a test's hand-made fake, as `ioOf` reads one) is
 * left as it is.
 */
const drainFromPause = Effect.fnUntraced(function* (engine: Engine) {
  const home = yield* StoreRoot;
  if (typeof engine.drainSessions !== 'function') return;
  const pause = yield* tried(() => readPause(home));
  const drain = DRAIN_OF[pauseModeOf(pause)];
  if (drain === 'lift') yield* asked('drainSessions', engine.drainSessions(null));
  else if (drain === 'put' && pause?.timeoutMs !== undefined)
    yield* asked('drainSessions', engine.drainSessions({ graceMs: pause.timeoutMs }));
});

/** Each session of `runs` the pause has parked (`parkedAmong`), read off the views the runtime reported on the pass. */
const parkedReported = (runs: readonly Run[], views: readonly TaskView[]) => {
  const reported = new Map(views.map((v) => [v.id, v]));
  return parkedAmong(runs, (taskId) => reported.get(taskId));
};

/** Each task of `runs` still finishing under the pause (`finishingAmong`), read off the views the runtime reported on the pass. */
const finishingReported = (runs: readonly Run[], views: readonly TaskView[], among: ReadonlyMap<string, readonly StepSpec[]>) => {
  const reported = new Map(views.map((v) => [v.id, v]));
  return finishingAmong(
    runs,
    (taskId) => reported.get(taskId),
    (run) => among.get(run.id) ?? [],
  );
};

/**
 * Each run of the pass's listing judged as the api serves it (`informedJudgements`), once the pass has advanced it, and kept in this
 * process's informer for the requests that read it until the next pass: a run at rest the informer still holds is not judged again, a run
 * the pass left unjudged leaves it, and so does a run gone from the store. Its branches as the pass wrote where they stand
 * (`standingSnapshot`), which a request reads them by too.
 */
const informed = Effect.fnUntraced(function* (
  e: Engine,
  informer: InformerMemo,
  runs: readonly Run[],
  { unjudged, reads }: Judging,
  verify: boolean,
) {
  const git = standingReader(yield* standingSnapshot());
  const home = yield* StoreRoot;
  const read = yield* informerReadNow(e, informer, verify, git, sameJudgement);
  const programs: ProgramsHeld = {};
  read.only(runs.map((run) => run.id));
  for (const run of runs) if (unjudged.has(run.id)) read.drop(run);
  return yield* informedJudgements(
    e,
    home,
    runs.filter((run) => !unjudged.has(run.id)),
    read,
    git,
    () => runs,
    (run) => {
      const own = reads?.get(run.id);
      return own === undefined ? Effect.succeed(undefined) : judgementOfRead(e, home, run, own, git, () => runs, programs);
    },
  );
});

/**
 * What the inbox owes the feed on this pass (`inboxNow`): its cards' clashes and their stalled waits, each run's wait read through the
 * pass's `released` and its phase as the pass judged it; none of either where the inbox does not read.
 */
const inboxOfPass = (runs: readonly Run[], released: RunReleased, { done }: Judging) =>
  inboxNow(runs, released, (id) => phaseOfStatus(done.get(id)?.status)).pipe(
    Effect.map(({ clashes, stalled }) => ({ clashes, waits: stalled }) satisfies { clashes?: FeedClashes; waits?: FeedWaits }),
    Effect.orElseSucceed(() => ({}) satisfies { clashes?: FeedClashes; waits?: FeedWaits }),
  );

/**
 * A run's phase as its word on the pass says it (`Assessment.status`), as a card's state reads it: `awaiting approval` waits on a person
 * as `waiting` does. Undefined for a run the pass did not judge.
 */
const phaseOfStatus = (status: RunStatusWord | undefined) =>
  (status === undefined ? undefined : STATUS_PHASE[status]) satisfies RunPhase | undefined;

/** Each word a pass judges a run with (`RunStatusWord`), as the phase a card's state reads. */
const STATUS_PHASE: Readonly<Record<RunStatusWord, RunPhase>> = {
  running: 'running',
  succeeded: 'succeeded',
  failed: 'failed',
  cancelled: 'cancelled',
  'awaiting approval': 'waiting',
  waiting: 'waiting',
};

/** What a pass has judged so far: each run it advanced, and each run it left unjudged with why (`Unjudged`). */
type Judging = {
  done: Map<string, Advanced>;
  unjudged: Map<string, Pick<Unjudged, 'why' | 'by'>>;
  /**
   * The read of each run the pass advanced without acting, which the informer's judgement of it is made off (`judgementOfRead`): kept
   * only where there is an informer.
   */
  reads?: Map<string, RunRead>;
};

/** A pass's empty `Judging`, which keeps the runs' reads only where the process keeps an informer. */
const judgingOf = (informer: InformerMemo | undefined) =>
  ({ done: new Map(), unjudged: new Map(), ...(informer ? { reads: new Map() } : {}) }) satisfies Judging;

/**
 * End each assignee that no longer stands, once its run is advanced: every run the pass judged that someone has in hand is judged as the
 * list judges it (`judgedNow`), so the tick ends one exactly when a read stops serving it (`assigneeStandingOf`, judged.verb.ts) —
 * `lapsed` while the run is in play, an ask having waited past its time, and `ended` once it is over. Only the assignee this pass read is
 * ended (`assignees.end`), so one given back and put again since stays; and the pass's words for the feed say the end at once
 * (`assigneeOnce`). Level-triggered: a run the pass did not end is read again on the next, a restart's first included. A run left unjudged
 * (`unreadable`) is left as it is.
 */
const assigneesEnded = Effect.fnUntraced(function* (e: Engine, home: string, judging: Judging) {
  const held = [...judging.done.values()].flatMap(({ run }) => (run.assignee ? [run] : []));
  if (!held.length) return;
  const door = yield* RunDoor;
  for (const summary of yield* judgedNow(e, home, held)) {
    const run = held.find((r) => r.id === summary.id);
    const done = judging.done.get(summary.id);
    if (!run?.assignee || !done || summary.unreadable !== null || summary.assignee !== null) continue;
    const how = RUN_PHASE_IN_PLAY[summary.phase] ? 'lapsed' : 'ended';
    if (!(yield* door.assignees.end(RunId.read(run.id), run.assignee.at, how))) continue;
    const { assignee: _, ...words } = done.feed;
    judging.done.set(run.id, { ...done, feed: { ...words, unassigned: { since: run.assignee.at, how } } });
  }
});

/**
 * Why a run was left unjudged: a read of one of its tasks' journals was refused (`unreadableJournal`), in the runtime's words, `by` the
 * `journal`; or it froze no workflow and its folder does not load (`unloadedFolder`), in the refusal's words, `by` the `folder`.
 */
class Unjudged extends Data.TaggedError('Unjudged')<{ why: string; by: 'journal' | 'folder' }> {}

/** Every run the memo holds that the store no longer lists taken out of it: a run `nemia delete runs` forgot. */
const forgotten = (memo: RestMemo, runs: readonly Run[]) => {
  const listed = new Set(runs.map((r) => r.id));
  for (const id of memo.runs.keys()) if (!listed.has(id)) memo.runs.delete(id);
};

/**
 * One run of the pass's listing (`PassRead`) judged into `judging` (`advanceResting`), and what it was judged: undefined when a read of its
 * journal was refused or its unfrozen folder does not load, the run then left unjudged with why (`Unjudged`).
 */
const judged = (e: Engine, judging: Judging, pass: PassRead, run: Run, resting: RestingPass | undefined, slot?: RunSlot) =>
  advanceResting(e, run, pass, resting, slot, judging.reads).pipe(
    Effect.map((advanced) => {
      judging.done.set(run.id, advanced);
      return advanced;
    }),
    Effect.catchTag('Unjudged', ({ why, by }) =>
      Effect.sync(() => {
        judging.unjudged.set(run.id, { why, by });
        return undefined;
      }),
    ),
  );

/**
 * Each run with nothing filed judged, oldest first (`admissionOrder`), against the runs in flight so far under the cap `cap`: those the
 * pass judged in flight and those it left unjudged, and each waiting run once it filed or went unjudged. Answers the runs in flight at the
 * end.
 */
const waitingJudged = Effect.fn('waitingJudged')(function* (
  e: Engine,
  judging: Judging,
  pass: PassRead,
  resting: RestingPass | undefined,
  cap: RunSlot['cap'],
) {
  let counted = [...judging.done.values()].filter((a) => a.inFlight).length + judging.unjudged.size;
  for (const run of admissionOrder(pass.runs.filter((r) => !hasStarted(r)))) {
    const advanced = yield* judged(e, judging, pass, run, resting, { inFlight: counted, cap });
    if (!advanced || advanced.inFlight) counted++;
  }
  return counted;
});

/** A run's feed as the pass judged it, keyed by its id, for `emitFeed`: none for a run the pass did not judge. */
const feedOf = <F>(id: string, judged: { feed: F } | undefined) => (judged ? [[id, judged.feed] as const] : []);

/**
 * Why the feed could not be written with what the pass judged (`emitFeed`), the store's pause it read at its start (`pause`, whose
 * put and lift the feed says), each factory's level in force it read beside it (`levels`, whose changes the feed says) and each
 * factory's `ConflictsPending` condition (`conflicts`, whose turns the feed says), each recorded factory's library adds (`missing`, whose
 * missing adds the feed says), each card the triggers of its factory clash on (`clashes`, whose clashes begun and ended the feed says)
 * and the store's readiness the daemon last read, and the calls no role granted (`ungranted`, whose records the feed says once each)
 * (`readiness`, whose moves the feed says) and whether her session runs an older definition (`nemia`, whose moves the feed says) —
 * each undefined where it was not read, and nothing is said of it — or undefined once it was:
 * never the pass's failure.
 */
const feedErrorOf = (
  home: string,
  runs: readonly Run[],
  { done, unjudged }: Judging,
  pause: Pause | null,
  {
    levels,
    conflicts,
    missing,
    readiness,
    nemia,
    clashes,
    waits,
    ungranted,
  }: {
    ungranted: readonly UngrantedRecord[] | undefined;
    levels: readonly FactoryLevel[] | undefined;
    conflicts: FeedConflicts | undefined;
    missing: FeedMissing | undefined;
    readiness: (() => FeedReadiness | undefined) | undefined;
    nemia: (() => FeedNemia | undefined) | undefined;
    clashes?: FeedClashes | undefined;
    waits?: FeedWaits | undefined;
  },
) =>
  Effect.exit(
    emitFeed(new Map(runs.flatMap((run) => feedOf(run.id, done.get(run.id)))), {
      unjudged: new Set(unjudged.keys()),
      pause,
      ...resumedOf(home),
      ...(levels === undefined ? {} : { levels }),
      ...(conflicts === undefined ? {} : { conflicts }),
      ...(missing === undefined ? {} : { missing }),
      ...(clashes === undefined ? {} : { clashes }),
      ...(waits === undefined ? {} : { waits }),
      ...(ungranted === undefined ? {} : { ungranted }),
      ...readOf(readiness?.()),
      ...nemiaOf(nemia?.()),
    }),
  ).pipe(
    Effect.map((written) =>
      Exit.isSuccess(written)
        ? undefined
        : `the feed (${feedFile(home)}) was not written on this pass: ${(Cause.squash(written.cause) as Error).message}`,
    ),
  );

/** Who last lifted the store's pause by hand, as `emitFeed` takes it (`readResumed`): none where nobody the api resolved has. */
const resumedOf = (home: string) => {
  const resumed = readResumed(home);
  return resumed === undefined ? {} : { resumed };
};

/** The store's readiness as `emitFeed` takes it: none where the daemon has read none. */
const readOf = (readiness: FeedReadiness | undefined) => (readiness === undefined ? {} : { readiness });

/** Whether her session runs an older definition as `emitFeed` takes it: none where the daemon has read none. */
const nemiaOf = (nemia: FeedNemia | undefined) => (nemia === undefined ? {} : { nemia });

/**
 * The pass as reported, with why the feed was not written (`feedErrorOf`): each run judged in the store's order, the queue's card, and
 * the runtime's refused moves and unreadable journals — the runtime's line for a cause a run was left unjudged for said once, on the
 * run's line — and each run left out because its unfrozen folder does not load, in the refusal's words.
 */
const passOf = (
  report: TickReport,
  runs: readonly Run[],
  judging: Judging,
  queue: QueueStarted | undefined,
  feedError: string | undefined,
) => {
  const refused = report.refused ?? [];
  const unobserved = report.unobserved ?? [];
  const stalled = new Set(refused.map((m) => m.taskId));
  const admitted = report.views.filter((v) => v.admission === 'admitted' && !stalled.has(v.id)).length;
  const causes = new Set([...judging.unjudged.values()].filter((u) => u.by === 'journal').map((u) => u.why));
  const unreadable = [
    ...(report.unreadable ?? []).filter((why) => !causes.has(why)),
    ...[...judging.unjudged].map(([id, { why, by }]) =>
      by === 'journal'
        ? `${id} is not advanced while a task it reads is unreadable: ${why}`
        : `${id} is not advanced while its workflow folder does not load: ${why}`,
    ),
  ];
  return {
    runs: runs.flatMap((run) => judging.done.get(run.id) ?? []),
    ...(queue ? { queue } : {}),
    ...(feedError ? { feedError } : {}),
    ...(refused.length ? { refused } : {}),
    ...(unreadable.length ? { unreadable } : {}),
    ...(unobserved.length ? { unobserved } : {}),
    ...(report.actions > 0 || admitted > 0 ? { runtime: { actions: report.actions, admitted } } : {}),
  };
};

/**
 * What the tick remembers of the runs at rest (`atRest`), in memory and nowhere else: for each, what its last full pass answered, and the
 * inputs it answered on — its record, asks and markers (their revisions), the run as read, and the result branches whose tips it would
 * read. And
 * `cursor`, where on the engine's feed the memo has read to: every task of every run appends to it (the runtime's journal), so an event for
 * a task of a run the memo holds takes the run out of it (`evictedBy`). Undefined until the first pass reads the feed. And `standing`,
 * what the pass's `standing` last read of each result branch against its run's `baseRef` (`StandingMemo`), which the place believes only
 * while the branch's commit is the one it was read of.
 *
 * A cache of a pure function, never a source of truth: nothing is written for it, a restarted daemon starts with an empty one and reads
 * and judges every run afresh, and no verb, `nemia get runs` or the api reads it. While a run's stamp holds, the pass is handed the
 * memo's run in place of its record (`keptOf`): an input of the run that the stamp does not cover is never read again.
 */
export type RestMemo = {
  cursor?: number;
  runs: Map<string, { stamp: string; run: Run; tipped: string[]; advanced: Omit<Advanced, 'run' | 'facts'> }>;
  settled?: ReadonlySet<string>;
  standing: StandingMemo;
};

/** A memo that holds nothing: what a daemon starts with, and what a test hands each pass to play a restart. */
export const freshRestMemo = () => ({ runs: new Map(), standing: freshStandingMemo() }) satisfies RestMemo as RestMemo;

/** Each engine's memo: one engine is one daemon's (`nemia up` makes one for all its passes), and one a test builds starts with none. */
const memos = new WeakMap<Engine, RestMemo>();
const restMemo = (e: Engine) => {
  let memo = memos.get(e);
  if (!memo) memos.set(e, (memo = freshRestMemo()));
  return memo;
};

/**
 * What a pass answers runs at rest by: the memo, read up to date with the feed, and the store's stamps; and how many runs it has answered
 * from memory so far (`rested`), this pass's alone.
 */
type RestingPass = {
  memo: RestMemo;
  stamps: Map<string, string>;
  verify: boolean;
  rested: number;
};

/** The memo's run for an id whose stamp is the one it was kept at, for the store to list in place of reading its record; else nothing. */
const keptOf =
  ({ memo, stamps }: RestingPass) =>
  (id: string) => {
    const kept = memo.runs.get(id);
    return kept !== undefined && kept.stamp === stamps.get(id) ? kept.run : undefined;
  };

/**
 * The memo brought up to the engine's feed — every run a task of which appended since takes it out — and the store stamped, before the pass
 * reads a record. Undefined, and nothing answered from memory, for an engine with no feed: without it nothing says a task moved.
 *
 * A memo that has read nothing reads the feed from its end: it holds no run a line before could concern. A journal with no feed yet
 * answers with the cursor it was given, and the memo then reads from the start on the next pass. A feed that went back — a journal
 * replaced or cut — or cannot be read empties the memo, and the next pass reads it from its end again (`followedFeed`).
 */
const restingPass = Effect.fn('restingPass')(function* (e: Engine, memo: RestMemo, verify: boolean) {
  if (typeof e.feed !== 'function') return undefined;
  if (!(yield* followedFeed(e, memo))) return undefined;
  const stamps = yield* (yield* RunDoor).runs.stamps();
  const resting: RestingPass = { memo, verify, stamps, rested: 0 };
  return resting;
});

/**
 * A run's full pass (`advancePass`), the pass's reads (`PassRead`) handed on: what it advanced, what holds it out of rest, and what it
 * rests on. Fails with `Unjudged` where a read of one of its tasks' journals was refused (`unreadableJournal`), or where it froze no
 * workflow and its folder does not load (`unloadedFolder`); with a refusal where the pass refused, and dies of anything else.
 */
const fullPass = Effect.fnUntraced(function* (e: Engine, run: Run, pass: PassRead, slot?: RunSlot) {
  const exit = yield* Effect.exit(advancePass(e, run, slot, pass).pipe(over(e)));
  if (Exit.isSuccess(exit)) return exit.value;
  const err = Cause.squash(exit.cause);
  const journal = unreadableJournal(err);
  if (journal !== undefined) return yield* new Unjudged({ why: journal, by: 'journal' });
  const folder = unloadedFolder(err);
  return folder === undefined ? yield* Effect.failCause(exit.cause) : yield* new Unjudged({ why: folder, by: 'folder' });
});

/**
 * One run's pass, answered from the memo where the run was at rest on its last full pass and nothing it was judged by has changed: its
 * files in the store stamp the same, the pass was handed the memo's own run for it (`keptOf`), nothing of its tasks is on the feed since
 * (`restingPass`), and every result branch it would read the tip of is where its record says (`tipsSeen`, off the heads the pass's one
 * `standing` a repository read, `tipsHold`). Otherwise a full pass (`advancePass`), kept in the memo if the run is at rest after it and the
 * pass left the run as it read: the run it advanced, with its marks laid over it (`advanced.run`), reads as the record did.
 *
 * Answered from memory, it costs no journal read, no observe and no git process of its own, and is counted (`rested`). With `verify`, it is
 * judged in full as well (`verified`), and a difference is died of: a change the memo missed is a bug in what it watches. Untraced: a run
 * judged in full is traced by its full pass (`advancePass`), and one answered from memory makes no span, counted on the pass's own. A run
 * judged in full gives the event loop up once it is (`Effect.yieldNow`), so the api's requests are answered between two runs and not
 * only once the pass ends: a pass's reads are synchronous, and it yields to no other fiber of its own accord (`meteredPass`).
 *
 * `pass` holds the pass's one listing, `run` among them, handed to every full pass: the store is not listed again, nor the
 * cap's slots read, nor a run others wait on, twice in a pass. `slot` is
 * `advance`'s, handed on to every full pass. A run with nothing filed comes here too — one called off before it started rests like any
 * other — and its answer from memory does not hang on the slot: a run at rest has nothing ready (`atRest`), and only a run with a step
 * ready wants a slot (`slotNeed`), so the cap holds it on no pass and it counts on none.
 */
const advanceResting = Effect.fnUntraced(function* (
  e: Engine,
  run: Run,
  pass: PassRead,
  resting: RestingPass | undefined,
  slot?: RunSlot,
  reads?: Map<string, RunRead>,
) {
  if (!resting) {
    const { advanced, read, acted } = yield* fullPass(e, run, pass, slot);
    if (reads && !acted) reads.set(run.id, read);
    yield* Effect.yieldNow;
    return advanced;
  }
  const { memo, stamps, verify } = resting;
  const stamp = stamps.get(run.id);
  const kept = memo.runs.get(run.id);
  const unchanged = kept !== undefined && stamp !== undefined && kept.stamp === stamp && kept.run === run;
  if (unchanged && tipsHold(run, kept.tipped, pass)) {
    countRested();
    resting.rested++;
    if (verify) yield* verified(e, run, pass, slot, kept.advanced);
    return { ...kept.advanced, run };
  }
  memo.runs.delete(run.id);
  const record = JSON.stringify(run);
  const { advanced, rest, read, acted } = yield* fullPass(e, run, pass, slot);
  if (reads && !acted) reads.set(run.id, read);
  if (rest && stamp !== undefined && JSON.stringify(advanced.run) === record) {
    const { run: _, facts: __, ...answered } = advanced;
    memo.runs.set(run.id, { stamp, run, tipped: rest.tipped, advanced: answered });
  }
  yield* Effect.yieldNow;
  return advanced;
});

/**
 * Whether every result branch the run rests on is where its record says (`tipsSeen`), off the heads the pass read (`headsFor`): never where
 * the pass did not read them, and the run is then judged in full.
 */
const tipsHold = (run: Run, tipped: readonly string[], pass: PassRead) => {
  if (!tipped.length || !isRepositoryRun(run)) return true;
  const heads = pass.standing && headsFor(pass.standing, run);
  return heads !== undefined && tipsSeen(run, tipped, heads) === undefined;
};

/**
 * A run the memo answered, its record read afresh and judged in full as well (`fullPass`): nothing where the two agree, and a defect naming
 * the run where its record reads otherwise than the memo's run, or where the full pass answers otherwise, finds it not at rest, or changed
 * the run it read.
 */
const verified = Effect.fn('verified')(function* (
  e: Engine,
  run: Run,
  pass: PassRead,
  slot: RunSlot | undefined,
  kept: Omit<Advanced, 'run'>,
) {
  const fresh = yield* (yield* RunDoor).runs.read(RunId.read(run.id));
  const record = JSON.stringify(fresh);
  if (record !== JSON.stringify(run))
    return yield* Effect.die(
      new Error(
        `the tick answered ${run.id} from its memo of runs at rest, and its record reads otherwise than the memo's run: ` +
          `an input of the run changed that its stamp does not watch — name it in RUN_INPUTS (src/rest/rest.ts) with what watches it — or the memo's run was changed in memory`,
      ),
    );
  const {
    advanced: { run: after, ...judged },
    blockers,
    rest,
  } = yield* fullPass(e, fresh, pass, slot);
  if (rest && isDeepStrictEqual(judged, kept) && JSON.stringify(after) === record) return;
  return yield* Effect.die(
    new Error(
      `the tick answered ${run.id} from its memo of runs at rest, and a full pass ${rest ? 'answers otherwise' : `finds it not at rest (${blockers.join(', ')})`}: ` +
        `an input of the run changed that the memo does not watch (rest.ts) — memo ${JSON.stringify(kept)}, pass ${JSON.stringify(judged)}`,
    ),
  );
});
