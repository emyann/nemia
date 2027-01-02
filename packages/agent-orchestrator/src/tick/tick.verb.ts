/**
 * The tick: one step of the daemon over the working set (`working-set.verb.ts`): the runtime's own tick, the runs the step names
 * reconciled one at a time (`reconcile.verb.ts`), and the decisions across runs (`store-step.verb.ts`). `tickRun` is the step over every
 * run the store marks open, which `nemia tick` and the tests run; the run controller runs a step over the runs a write or the runtime's
 * feed named (`controller/run.verb.ts`). A verb, reaching the runtime through the client (`runtime-client.ts`): an Effect program that
 * requires the engine as a service (`EngineService`), run by a caller with `runWith`.
 */
import os from 'node:os';
import { Clock, Effect } from 'effect';
import type { PassMovedOf, PassMoves } from '../../contracts/pass-moved.contract.ts';
import { EngineService, asked, refusedText, tried, type Engine, type RefusedMove } from '../runtime-client.ts';
import type { QueueStarted } from '../inbox/index.ts';
import { DRAIN_OF, pauseModeOf } from '../pause-machine/pause-machine.ts';
import { readPause } from '../pause/pause.store.ts';
import type { PauseStanding } from '../pause/pause.ts';
import { recordPassCost } from '../daemon/daemon.store.ts';
import { recentPasses, recordRecentPass } from '../meter/passes.store.ts';
import { type Settings, setting, StoreConfig } from '../config/config.store.ts';
import type { FeedNemia, FeedReadiness } from '../feed/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { Informer, informerFilling, passStarted } from '../rest/informer.verb.ts';
import { reportedEngine } from '../views/views.verb.ts';
import type { ScheduleStarted } from '../factory/schedule/schedule.ts';
import { meteredPass, noteSeen } from '../meter/tally.store.ts';
import { RECENT_KEPT, recentOf, sessionsOf, type PassCost, type Reading, type RecentPass } from '../meter/index.ts';
import { keepSeries } from '../series/series.store.ts';
import type { Advanced } from './advance.verb.ts';
import type { ForgettingLine } from '../forget/forgetting/forgetting.verb.ts';
import type { DiskReading } from '../disk/index.ts';
import { costOf, ioOf, meteredEngine, recordPassMetrics, recordStepMetrics, talliedIn } from '../meter/meter.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { evictedBy } from '../rest/index.ts';
import { reconciled } from './reconcile.verb.ts';
import { storeStep, type StoreStepped } from './store-step.verb.ts';
import { activityWritten } from '../stats/idle.verb.ts';
import { sessionAttemptsWritten } from '../stats/session-attempts.verb.ts';
import { workingSetOf, type WorkingSet } from './working-set.verb.ts';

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
   * entry no runtime wrote, on every pass while it lasts. And each run a read of whose tasks rejected so (`unreadableJournal`), or whose
   * steps do not read, an unfrozen folder or the steps it froze (`unloadedFolder`): it is left out of `runs` and of the feed, judged on no
   * pass until the journal or the steps read, and counted in flight, while every other run advances; its line carries the runtime's words,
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
   * reported admitted and not yet started, less those whose move it refused (`admitted`). Absent when both are none. A step reads it to
   * tick the runtime again at once (`passMoved`).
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
   * runtime reported on this pass (`finishingOf`); and each check it holds (`heldRead`): the pass admitted no queued task but the
   * server's own (`MACHINE_HARNESS`), started no queued card, and filed nothing new of any run (`assess`). Absent while the store is not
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

/**
 * A pass kept among the recent (`recordRecentPass`), with the time it took, which is measuring's, and the recent passes with it, oldest
 * first: read off the store by the first pass over the working set, and held in it from then on, since the pass is their one writer.
 */
const passKept = Effect.fnUntraced(function* (home: string, ws: WorkingSet, pass: RecentPass) {
  const t0 = performance.now();
  const before = ws.passes ?? (yield* recentPasses(home));
  yield* recordRecentPass(home, pass);
  const kept = [...before, pass].slice(-RECENT_KEPT);
  ws.passes = kept;
  return { ms: performance.now() - t0, kept };
});

/** The machine's load over the last minute, per core it has. */
const loadNow = () => {
  const [lastMinute = 0] = os.loadavg();
  return lastMinute / os.availableParallelism();
};

/**
 * What a step is handed from outside: where a queued card starts, the working set to reconcile (the engine's own by default; a fresh one,
 * `freshWorkingSet()`, plays a daemon restarted), whether it verifies, the quota the daemon last read, what its last sweep of the store's
 * disk read (`disk`), which the step keeps and never measures, and the store's readiness its last sweep read (`readiness`), and whether
 * her session runs an older definition (`nemia`), whose moves the step writes to the feed and never reads itself.
 */
export type TickOptions = {
  repo?: string;
  workingSet?: WorkingSet;
  verifyRest?: boolean;
  quota?: () => Reading | undefined;
  disk?: () => DiskReading | undefined;
  readiness?: () => FeedReadiness | undefined;
  nemia?: () => FeedNemia | undefined;
};

/**
 * What one step does: which runs it reconciles (`ids`, or `'open'` for every run the store marks open and the working set holds), whether
 * the runtime ticks (`engine`), and whether the step across runs runs even where no reconcile asked for it (`store`).
 */
export type TickPlan = { ids: readonly string[] | 'open'; engine: boolean; store: boolean };

/**
 * What a step answers, for the controller that wakes the keys: the pass as reported; when the step judged (`judgedAt`, milliseconds since
 * the epoch); for each key it judged — a run's id, `~store` for the step across runs, `~engine` for the runtime's tick — the instants at
 * which only the clock changes its judgement (`wakes`: a condition's overdue time, an assignee's return, a pause's timeout, a schedule's
 * fire, the runtime's own next move), empty where none stands; the runs another run's status freed (`waiters`); the runs the runtime's feed
 * named after the step's last tick (`named`); and whether the step ended with the runtime still moving (`moved`), which the controller
 * ticks again after its floor.
 */
type Stepped = {
  pass: Pass;
  judgedAt: number;
  wakes: ReadonlyMap<string, readonly number[]>;
  waiters: readonly string[];
  named: readonly string[];
  moved: boolean;
};

/** The key of the step across runs in `Stepped.wakes`: no run has it, since a run's key is its id. */
export const STORE_KEY = '~store';

/** The key of the runtime's own tick in `Stepped.wakes`. */
export const ENGINE_KEY = '~engine';

/** How many more times a step ticks the runtime before it ends while it moved: one tick admits what a run filed, the next starts it. */
const ENGINE_AGAIN = 2;

/**
 * What a pass moved, as `passMoved` reads it: the runtime's actions and admitted tasks, and the tasks the runs filed.
 * @param runtime What the runtime's pass moved (`Pass.runtime`), where it did.
 * @param filed The tasks the runs filed.
 */
const movesOf = (runtime: Pass['runtime'], filed: number) =>
  ({ actions: runtime?.actions ?? 0, admitted: runtime?.admitted ?? 0, filed }) satisfies PassMoves;

/**
 * Whether the step ticks the runtime again before it ends, rather than wait for a wake: what `contracts/pass-moved.contract.ts` proves.
 * @public
 */
export const passMoved: PassMovedOf = ({ actions, admitted, filed }) => actions > 0 || filed > 0 || admitted > 0;

/**
 * Every run the store marks open, reconciled once after one engine tick, and the step across runs after it: what `nemia tick` and a test
 * run. The whole daemon is this step run over what a write named (`tickStep`).
 *
 * Fails with the refusal a read threw (`Refusal`: the ceilings, `WF_VERIFY_REST`, a record); dies of anything else.
 * @param options What the step is given (`TickOptions`).
 */
export const tickRun = Effect.fn('tick')(function* (options: TickOptions = {}) {
  const { pass } = yield* tickStep(options, { ids: 'open', engine: true, store: true });
  return pass;
});

/**
 * One step: the runtime's own tick (where `plan.engine`), which admits what waits per pool under the ceiling `engine()` gave it
 * (`WF_MAX_CONCURRENT`), the filed `priority` first, and starts it on its next step; then the runs of `plan.ids`, with those the engine's
 * feed names, each reconciled (`reconciled`); then the step across runs (`storeStep`), where `plan.store` or a reconcile asked for it.
 * Metered as it goes (`meteredPass`), and its cost written down (`recordPassCost`), kept among the recent passes (`recordRecentPass`)
 * with the quota `quota` reads, the disk's reading `disk` hands and the checks the step filed, rolled from there into the series
 * (`keepSeries`), put into the step's metrics (`recordPassMetrics`) and returned. A step run inside another's meter is counted as part of
 * that one and carries no cost of its own.
 * @param options What the step is given (`TickOptions`).
 * @param plan What the step does (`TickPlan`).
 */
export const tickStep = Effect.fn('tickStep')(function* (options: TickOptions, plan: TickPlan) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const config = yield* StoreConfig;
  const ws = options.workingSet ?? workingSetOf(e);
  const given: StepGiven = {
    repo: options.repo ?? process.cwd(),
    verify: options.verifyRest ?? (yield* setting('verifyRest')),
    ...(options.readiness ? { readiness: options.readiness } : {}),
    ...(options.nemia ? { nemia: options.nemia } : {}),
  };
  const { io0, value, ms, tallies, io1 } = yield* talliedIn(
    e,
    Effect.gen(function* () {
      const io0 = yield* ioOf(e);
      return { io0, ...(yield* meteredPass(stepped(meteredEngine(e), ws, given, plan))), io1: yield* ioOf(e) };
    }),
  );
  yield* recordStepMetrics(value.pass.runs.flatMap((advanced) => advanced.facts ?? []));
  if (!tallies) {
    const untallied: Stepped = value;
    return untallied;
  }
  const t0 = performance.now();
  const measured = costOf(tallies, ms, io0, io1);
  const cost: PassCost = {
    ...measured,
    overheadMs: measured.overheadMs + (performance.now() - t0),
    ...(value.pass.unobserved ? { unobserved: value.pass.unobserved } : {}),
  };
  const ring = yield* passKept(home, ws, recentOf(cost, { quota: options.quota?.(), checks: tallies.checks, disk: options.disk?.() }));
  const written = yield* tried(() => recordPassCost(home, cost) + ring.ms + seriesKept(home, ring.kept, config));
  yield* recordPassMetrics(cost);
  const tallied: Stepped = { ...value, pass: { ...value.pass, cost: { ...cost, overheadMs: cost.overheadMs + written } } };
  return tallied;
});

/** What a step is given beyond the plan: where a queued card starts, whether it verifies, and what the feed says beside the runs. */
type StepGiven = { repo: string; verify: boolean; readiness?: () => FeedReadiness | undefined; nemia?: () => FeedNemia | undefined };

/**
 * The step `tickStep` meters, in this order, and the step ticks the runtime again before it ends, at most `ENGINE_AGAIN` times, while it
 * moved something (`passMoved`): a filed task is admitted by the first of those ticks and started by the second. The runs the feed names
 * after them are answered as `named`, for the controller to reconcile. Each key it judged answers the instants at which only the clock
 * changes its judgement (`Stepped.wakes`). In this order:
 * - the sessions' drain is put as the pause stands (`drainFromPause`), then the runtime ticks and reports its views, which the runs are
 *   judged off (`reportedEngine`);
 * - the engine's feed is read from where the last step left it, and each run of the working set a task of which appended is named
 *   (`followedEngine`);
 * - the runs of the plan and those named are reconciled (`reconciled`);
 * - the step across runs, where the plan or a reconcile asks for it (`storeStep`);
 * - the long-lived sessions' attempts that started or ended are written as rows, off the views of the step's last tick
 *   (`sessionAttemptsWritten`), and so is whether each factory is at work or idle, and why (`activityWritten`);
 * - where the process keeps an informer (`Informer`, the api's daemon), the step begins its number first (`passStarted`), and the
 *   reconciles judge each run as the api serves it and keep it there, so a request reads what the step judged. The first step runs
 *   under `informerFilling`, which holds the requests back until it ends and which it never waits on itself.
 *
 * A run a read of whose task journal is refused (`unreadableJournal`), or whose steps do not read, an unfrozen folder or the steps it
 * froze (`unloadedFolder`), is left unjudged, out of the feed's `removed` and counted in flight; a pause's reads leave it out
 * (`stepsAmong`).
 * An engine's report that carries no refusals — a test's fake — is read as having none.
 */
const stepped = (engine: Engine, ws: WorkingSet, given: StepGiven, plan: TickPlan) =>
  Effect.flatMap(Informer, (informer) => {
    const step = steppedOnce(engine, ws, given, plan);
    return informer ? informerFilling(informer, step) : step;
  });

/**
 * The pass with what the runtime did over all of the step's ticks: the actions it took in each, and the tasks the last reported admitted.
 * @param base The pass as the last tick's report and the runs judged make it.
 * @param acted The actions the step's ticks took, together.
 */
const ranOver = (base: ReturnType<typeof passOf>, acted: number) =>
  base.runtime === undefined && acted === 0 ? base : { ...base, runtime: { actions: acted, admitted: base.runtime?.admitted ?? 0 } };

/**
 * The instants at which only the clock changes what each key judged decides, by key: each run's, the step across runs' where it ran, and
 * the runtime's where it ticked, each empty where none stands.
 * @param runs Each run judged, and the instant its judgement next changes, or null.
 * @param store What the step across runs answered, where it ran.
 * @param engine What the last tick of the runtime answered, where it ticked.
 */
const wakesOf = (runs: ReadonlyMap<string, number | null>, store: { at?: number } | undefined, engine: { at?: number } | undefined) => {
  const wakes = new Map<string, readonly number[]>();
  for (const [id, at] of runs) wakes.set(id, at === null ? [] : [at]);
  if (store) wakes.set(STORE_KEY, store.at === undefined ? [] : [store.at]);
  if (engine) wakes.set(ENGINE_KEY, engine.at === undefined ? [] : [engine.at]);
  return wakes;
};

/**
 * One tick of the runtime as a step makes it: the drain put as the pause stands, the tick, the sessions it saw noted, the views kept in the
 * working set, and the moment it ended.
 * @param engine The engine to tick.
 * @param ws The working set, whose views the tick reports into.
 */
const tickedOnce = Effect.fnUntraced(function* (engine: Engine, ws: WorkingSet) {
  yield* drainFromPause(engine);
  const ticked = yield* asked('tick', engine.tick());
  noteSeen({ ...sessionsOf(ticked, Date.now()), load: loadNow() });
  ws.views = ticked.views ?? [];
  return { ticked, at: yield* Clock.currentTimeMillis };
});

/**
 * The runtime ticked again while the step moved it, at most `ENGINE_AGAIN` times (`passMoved`): what a filed task's hand-off needs, one
 * tick admitting it and the next starting it. The runs the feed names after each tick are gathered, for the controller to reconcile.
 * @param engine The engine to tick.
 * @param ws The working set, whose feed cursor and views the ticks move.
 * @param before What the step's ticks so far left: the last report, the instant the runtime's next move falls at, the actions taken.
 */
const handedOff = Effect.fnUntraced(function* (
  engine: Engine,
  ws: WorkingSet,
  before: { report: TickReport | undefined; engineDue: number | undefined; acted: number; moved: boolean },
) {
  const door = (yield* RunDoor).runs;
  const named = new Set<string>();
  let { report, engineDue, acted, moved } = before;
  for (let again = 0; moved && again < ENGINE_AGAIN; again++) {
    const next = yield* tickedOnce(engine, ws);
    report = next.ticked;
    acted += report.actions;
    engineDue = report.dueInMs === undefined ? undefined : next.at + report.dueInMs;
    const known = new Set([...(yield* door.opened()), ...ws.runs.keys()]);
    for (const id of yield* followedEngine(reportedEngine(engine, ws.views), ws, known)) named.add(id);
    moved = passMoved(movesOf(passOf(report, [], ws).runtime, 0));
  }
  return { report, engineDue, acted, moved, named: [...named] };
});

const steppedOnce = Effect.fn('pass')(function* (engine: Engine, ws: WorkingSet, given: StepGiven, plan: TickPlan) {
  const informer = yield* Informer;
  if (informer) passStarted(informer);
  const judgedAt = yield* Clock.currentTimeMillis;
  const first = plan.engine ? yield* tickedOnce(engine, ws) : undefined;
  const e = reportedEngine(engine, ws.views);
  const door = (yield* RunDoor).runs;
  const open = plan.ids === 'open' || plan.engine ? new Set([...(yield* door.opened()), ...ws.runs.keys()]) : new Set<string>();
  const followed = plan.engine ? yield* followedEngine(e, ws, open) : [];
  const ids = [...new Set([...(plan.ids === 'open' ? open : plan.ids), ...followed])];
  const reconcile = yield* reconciled(e, ws, ids, given.verify);
  const store: StoreStepped = plan.store || reconcile.signal ? yield* storeStep(e, ws, given) : {};
  ws.stood = undefined;
  const filed = [...ws.reported.values()].reduce((n, r) => n + r.filed.length, 0);
  const report = first?.ticked;
  const moved = passMoved(movesOf(report ? passOf(report, [], ws).runtime : undefined, filed));
  const start = { report, engineDue: dueAt(first), acted: report?.actions ?? 0, moved };
  const handed = yield* handedOff(engine, ws, start);
  if (handed.report) {
    yield* sessionAttemptsWritten(engine, ws.views);
    yield* activityWritten(ws);
  }
  const runs = [...ws.reported.values()].sort((a, b) => a.run.id.localeCompare(b.run.id));
  ws.reported.clear();
  const pass = { ...ranOver(passOf(handed.report, runs, ws), handed.acted), ...store } satisfies Pass;
  const wakes = wakesOf(
    reconcile.wakes,
    plan.store || reconcile.signal ? { at: store.wakeAt } : undefined,
    handed.report ? { at: handed.engineDue } : undefined,
  );
  return { pass, judgedAt, wakes, waiters: reconcile.waiters, named: handed.named, moved: handed.moved } satisfies Stepped;
});

/**
 * The instant the runtime's next move by its own clock falls at, off a tick's report and the moment it ended; none where it owes none.
 * @param ticked The tick as `tickedOnce` answers it, where the step made one.
 */
const dueAt = (ticked: { ticked: TickReport; at: number } | undefined) =>
  ticked?.ticked.dueInMs === undefined ? undefined : ticked.at + ticked.ticked.dueInMs;

/**
 * The runs of the working set a task of which appended to the engine's feed since the last step read it (`evictedBy`): every run, where
 * the feed went back, was cut, cannot be read or the engine keeps none, since nothing then says which moved. The first read goes from the
 * feed's end and names none: the runs it would name were read when the working set was loaded. A journal with no feed yet answers with
 * the cursor it was given, and the next read begins at the start.
 * @param e The engine whose feed is read.
 * @param ws The working set, whose cursor the read moves.
 * @param open Every run the store marks open, which an unreadable feed names.
 */
const followedEngine = Effect.fn('followedEngine')(function* (e: Engine, ws: WorkingSet, open: ReadonlySet<string>) {
  if (typeof e.feed !== 'function') return [...open];
  const read = Effect.gen(function* () {
    if (ws.cursor === undefined) {
      const { cursor } = yield* e.feed(Number.MAX_SAFE_INTEGER);
      ws.cursor = cursor >= Number.MAX_SAFE_INTEGER ? 0 : cursor;
      return [] as string[];
    }
    const { entries, cursor, expired } = yield* e.feed(ws.cursor);
    const back = cursor < ws.cursor || expired !== undefined;
    ws.cursor = cursor;
    return back
      ? [...open]
      : [
          ...evictedBy(
            entries.map((f) => f.taskId),
            new Set(ws.runs.keys()),
          ),
        ];
  });
  return yield* read.pipe(
    Effect.catch((err) =>
      Effect.gen(function* () {
        yield* Effect.logWarning(
          `the engine's feed did not read (${err instanceof Error ? err.message : String(err)}): every run is reconciled, and the feed read from its end on the next step`,
        );
        ws.cursor = undefined;
        return [...open];
      }),
    ),
  );
});

/**
 * The sessions' drain as the store's pause says it, put again on each step before the engine's tick, so a pause put or lifted by any hand
 * — or a daemon restarted under one — is honoured by the next step: a pause with a timeout puts the drain at that timeout, which the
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

/**
 * The pass as reported: each run reconciled since the last report in the store's order, and the runtime's refused moves and unreadable
 * journals — the runtime's line for a cause a run was left unjudged for said once, on the run's line — and each run left out because its
 * steps do not read, in the refusal's words. A step that did not tick the runtime reports none of the runtime's.
 * @param report What the runtime's tick reported, where the step ticked it.
 * @param runs Each run reconciled, judged.
 * @param ws The working set, whose unjudged runs are said.
 */
const passOf = (report: TickReport | undefined, runs: readonly Advanced[], ws: WorkingSet) => {
  const refused = report?.refused ?? [];
  const unobserved = report?.unobserved ?? [];
  const stalled = new Set(refused.map((m) => m.taskId));
  const admitted = (report?.views ?? []).filter((v) => v.admission === 'admitted' && !stalled.has(v.id)).length;
  const causes = new Set([...ws.unjudged.values()].filter((u) => u.by === 'journal').map((u) => u.why));
  const unreadable = [
    ...(report?.unreadable ?? []).filter((why) => !causes.has(why)),
    ...[...ws.unjudged].map(([id, { why, by }]) =>
      by === 'journal'
        ? `${id} is not advanced while a task it reads is unreadable: ${why}`
        : `${id} is not advanced while its steps do not read: ${why}`,
    ),
  ];
  return {
    runs: [...runs],
    ...(refused.length ? { refused } : {}),
    ...(unreadable.length ? { unreadable } : {}),
    ...(unobserved.length ? { unobserved } : {}),
    ...(report && (report.actions > 0 || admitted > 0) ? { runtime: { actions: report.actions, admitted } } : {}),
  };
};
