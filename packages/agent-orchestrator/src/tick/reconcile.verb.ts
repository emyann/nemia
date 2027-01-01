/**
 * The reconcile of runs: each run a key names read from the store as it is now, judged once (`advancePass`) and the judgement kept in the
 * working set (`working-set.verb.ts`). It reads the run's present state and acts on that alone, so it is right however it was woken, and
 * right after a restart with nothing in memory. A verb, reaching the runtime through the client (`runtime-client.ts`).
 *
 * A run whose record is gone leaves the working set and is said gone, to the feed, the informer and the observed status. A run with
 * nothing filed that no one called off is only kept: the step across runs judges it under the cap (`store-step.verb.ts`). Every other run
 * is advanced with a `PassRead` over the working set, then judged as the lists serve it and its observed status written
 * (`runStatusesObserved`), which this controller alone writes, in every process. A run finished and owed nothing more leaves the
 * working set there (`leavesWorkingSet`, in the store step), its row closed.
 */
import { Cause, Data, Effect, Exit } from 'effect';
import { over, unreadableJournal, type Engine } from '../runtime-client.ts';
import type { RunSlot } from '../cap/cap.ts';
import { passRead, type PassRead } from '../cap/cap.verb.ts';
import { passRevisions } from '../revisions/pin.verb.ts';
import { StoreConfig } from '../config/config.store.ts';
import { passParents } from '../views/views.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { thawed } from '../runs/kept-runs.store.ts';
import { unloadedFolder } from '../steps/steps.ts';
import { hasStarted } from '../wait/wait.ts';
import { joinsMoved } from '../joined/joined.verb.ts';
import { runEnded } from '../run-ending/run-ending.ts';
import { passStanding, standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { dropInformed, Informer, informedJudgements, informerReadNow, type InformerMemo } from '../rest/informer.verb.ts';
import { judgementOfRead, judgementsOf, type StandingsHeld, sameJudgement } from '../summary/judgement.verb.ts';
import { type Judged, type Observed, runStatusesObserved } from '../run-status/run-status.verb.ts';
import { advancePass, type Advanced } from './advance.verb.ts';
import type { RunRead } from './told.verb.ts';
import { dropped, finishedSaid, openRuns, type UnjudgedWhy, type WorkingSet } from './working-set.verb.ts';

/**
 * Why a run was left unjudged: a read of one of its tasks' journals was refused (`unreadableJournal`), in the runtime's words, `by` the
 * `journal`; or its steps do not read, an unfrozen folder or the steps it froze (`unloadedFolder`), in the refusal's words, `by` the
 * `folder`.
 */
class Unjudged extends Data.TaggedError('Unjudged')<UnjudgedWhy> {}

/** What a batch of judgements holds so far: each run advanced, each run left unjudged with why, and the reads each is judged by. */
export type Judging = {
  done: Map<string, Advanced>;
  unjudged: Map<string, UnjudgedWhy>;
  /** The read of each run advanced without acting, which the judgement the status is recorded from is made off (`judgementOfRead`). */
  reads: Map<string, RunRead>;
};

/** An empty `Judging`. */
export const judgingOf = () => ({ done: new Map(), unjudged: new Map(), reads: new Map() }) satisfies Judging;

/**
 * A run's full pass (`advancePass`), the pass's reads (`PassRead`) handed on: what it advanced, what holds it out of rest, and what it
 * rests on. Fails with `Unjudged` where a read of one of its tasks' journals was refused (`unreadableJournal`), or where its steps do
 * not read, an unfrozen folder or the steps it froze (`unloadedFolder`); with a refusal where the pass refused, and dies of anything else.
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
 * One run of `pass`'s listing judged into `judging` (`advancePass`), and what it was judged: undefined when a read of its journal was
 * refused or its steps do not read, the run then left unjudged with why (`Unjudged`). A run judged gives the event loop up
 * once it is (`Effect.yieldNow`), so the api's requests are answered between two runs: a pass's reads are synchronous, and it yields to
 * no other fiber of its own accord (`meteredPass`).
 * @param e The engine the run is judged through.
 * @param judging What the batch has judged so far.
 * @param pass What the batch reads once for every run it judges.
 * @param run The run to judge.
 * @param slot The cap on runs in flight as it stands for this run, handed on to the pass.
 */
export const judged = (e: Engine, judging: Judging, pass: PassRead, run: Run, slot?: RunSlot) =>
  fullPass(e, run, pass, slot).pipe(
    Effect.map(({ advanced, read, acted }) => {
      if (!acted) judging.reads.set(run.id, read);
      judging.done.set(run.id, advanced);
      judging.unjudged.delete(run.id);
      return advanced;
    }),
    Effect.tap(() => Effect.yieldNow),
    Effect.catchTag('Unjudged', ({ why, by }) =>
      Effect.sync(() => {
        judging.unjudged.set(run.id, { why, by });
        judging.done.delete(run.id);
        return undefined;
      }),
    ),
  );

/**
 * What a batch of runs judged is kept as in the working set: each run advanced is its latest judgement and one the feed and the pass's
 * report say, each run left unjudged is so marked, and a run the batch filed is counted.
 * @param ws The working set.
 * @param judging What the batch judged.
 */
export const kept = (ws: WorkingSet, judging: Judging) => {
  for (const [id, advanced] of judging.done) {
    ws.advanced.set(id, advanced);
    ws.reconciled.set(id, advanced);
    ws.reported.set(id, advanced);
    ws.unjudged.delete(id);
  }
  for (const [id, why] of judging.unjudged) {
    ws.unjudged.set(id, why);
    ws.advanced.delete(id);
  }
};

/**
 * The observed status of `runs` written from `judged`, a failure of the write said and left for the next pass.
 * @param e The engine the runs are judged through.
 * @param runs The runs the batch judged.
 * @param judged What was made of each of them.
 */
const recorded = (e: Engine, runs: readonly Run[], judged: ReadonlyMap<string, Judged>) =>
  runStatusesObserved(e, runs, judged, Date.now()).pipe(
    Effect.catchCause((cause) =>
      Effect.as(Effect.logWarning(`the runs' observed status was not recorded on this pass: ${Cause.pretty(cause)}`), {
        ended: new Set(),
        asks: new Map(),
      } satisfies Observed as Observed),
    ),
  );

/**
 * Each run of `runs` judged through `informer` (`informedJudgements`): one it judged and nothing moved since is not judged again, and
 * every judgement it makes is kept for the requests that read the run. A run the batch left unjudged is judged as so.
 * @param e The engine the runs are judged through.
 * @param informer The informer the process keeps.
 * @param ws The working set, whose open runs are the listing the judgements read.
 * @param runs The runs the batch judged.
 * @param judging What the batch judged and read.
 * @param verify Whether each run the informer answers is judged afresh too (`WF_VERIFY_REST`).
 */
const informedBy = Effect.fnUntraced(function* (
  e: Engine,
  informer: InformerMemo,
  ws: WorkingSet,
  runs: readonly Run[],
  { unjudged, reads }: Judging,
  verify: boolean,
) {
  const home = yield* StoreRoot;
  const git = standingReader(yield* standingSnapshot());
  const listing = openRuns(ws);
  const programs: StandingsHeld = {};
  const config = yield* StoreConfig;
  const read = yield* informerReadNow(
    e,
    informer,
    verify,
    git,
    sameJudgement,
    runs.map((run) => run.id),
  );
  for (const run of runs) if (unjudged.has(run.id)) read.drop(run);
  const informed = yield* informedJudgements(
    e,
    home,
    runs.filter((run) => !unjudged.has(run.id)),
    read,
    git,
    () => listing,
    (run) => {
      const own = reads.get(run.id);
      return own === undefined
        ? Effect.succeed(undefined)
        : Effect.provideService(
            judgementOfRead(e, home, run, own, git, () => listing, programs),
            StoreConfig,
            config,
          );
    },
    passParents(ws.rest, verify),
  );
  const judged = new Map<string, Judged>();
  for (const run of runs) {
    const why = unjudged.get(run.id);
    const one = why === undefined ? informed.runs.get(run.id) : ({ unjudged: why.why, steps: [] } satisfies Judged);
    if (one !== undefined) judged.set(run.id, one);
  }
  return judged;
});

/**
 * Each run of `runs` judged with no informer: off what the batch read of it (`judgementOfRead`) or, for a run it acted on, off one listing
 * (`judgementsOf`). A run the batch left unjudged is judged as so.
 * @param e The engine the runs are judged through.
 * @param ws The working set, whose open runs are the listing the judgements read.
 * @param runs The runs the batch judged.
 * @param judging What the batch judged and read.
 */
const judgedAlone = Effect.fnUntraced(function* (e: Engine, ws: WorkingSet, runs: readonly Run[], { unjudged, reads }: Judging) {
  const home = yield* StoreRoot;
  const git = standingReader(yield* standingSnapshot());
  const listing = openRuns(ws);
  const programs: StandingsHeld = {};
  const judged = new Map<string, Judged>();
  const rest: Run[] = [];
  for (const run of runs) {
    const why = unjudged.get(run.id);
    if (why !== undefined) {
      judged.set(run.id, { unjudged: why.why, steps: [] });
      continue;
    }
    const own = reads.get(run.id);
    const one = own === undefined ? undefined : yield* judgementOfRead(e, home, run, own, git, () => listing, programs);
    if (one === undefined) rest.push(run);
    else judged.set(run.id, one);
  }
  if (rest.length > 0)
    for (const [id, one] of (yield* judgementsOf(e, home, rest, git, () => listing, passParents(ws.rest, (yield* StoreConfig).verifyRest)))
      .runs)
      judged.set(id, one);
  return judged;
});

/**
 * Each run of `runs` judged as the api serves it — through the informer where the process keeps one — and its observed status written
 * where it differs from the run's row (`runStatusesObserved`). This controller alone writes the status, whatever the process: the lists
 * are served from it. A run the batch left unjudged is recorded as so. Whether each asks
 * something of a person is kept in the working set. Answers the runs whose status is written as finished.
 * @param e The engine the runs are judged through.
 * @param ws The working set, whose open runs are the listing the judgements read.
 * @param runs The runs the batch judged.
 * @param judging What the batch judged and read.
 * @param verify Whether each run the informer answers is judged afresh too (`WF_VERIFY_REST`).
 */
export const observed = Effect.fn('observed')(function* (
  e: Engine,
  ws: WorkingSet,
  runs: readonly Run[],
  judging: Judging,
  verify: boolean,
) {
  const informer = yield* Informer;
  const judged = informer ? yield* informedBy(e, informer, ws, runs, judging, verify) : yield* judgedAlone(e, ws, runs, judging);
  const { ended, asks } = yield* recorded(e, runs, judged);
  for (const [id, asked] of asks) ws.asks.set(id, asked);
  return ended;
});

/**
 * What a reconcile of a batch of runs tells the controller: when each run judged next changes by the clock alone, which runs another's
 * status frees, and whether the store step is due.
 */
type Reconciled = {
  /**
   * Each run judged, by id, and the first moment only the clock changes its judgement (`Advanced.wakeAt`), null where none stands: the
   * controller arms the run's timer at it, or takes the timer back.
   */
  wakes: Map<string, number | null>;
  /**
   * Where a run's status changed, the runs of the working set held out of rest by a hold or a wait on another run (`hold`, `waiting`,
   * `join`), which only another run's status lifts, and each run whose join last saw a part otherwise than it stands now (`joinsMoved`):
   * the controller reconciles them, so they come back at once and not by the clock.
   */
  waiters: string[];
  /** Whether something moved that the store step reads: a run filed, finished, started or changed in flight, or one waits under the cap. */
  signal: boolean;
};

/** The blockers of rest that only another run's status lifts: what a reconcile wakes the runs held by when a status changes. */
const WAITS_ON_A_RUN = new Set(['hold', 'waiting', 'ask', 'join']);

/**
 * Each of `ids` read from the store, its stamp first, so a write between the two is read as changed next time: the runs found, and
 * the ids the store no longer has, which leave the working set.
 * @param ws The working set the runs are kept in.
 * @param ids The runs to read.
 * @param forgotten Called with each id the store no longer has, to take it out of what else holds it.
 */
const loaded = Effect.fnUntraced(function* (ws: WorkingSet, ids: readonly string[], forgotten: (id: string) => void) {
  const door = (yield* RunDoor).runs;
  const batch: Run[] = [];
  const gone = new Set<string>();
  for (const id of new Set(ids)) {
    const rid = yield* Effect.try({ try: () => RunId.read(id), catch: () => undefined }).pipe(Effect.orElseSucceed(() => undefined));
    const stamp = rid === undefined ? undefined : yield* door.stamp(rid);
    const run = rid === undefined ? undefined : yield* door.find(rid);
    if (run === undefined) {
      dropped(ws, id, true);
      gone.add(id);
      forgotten(id);
      continue;
    }
    const own = thawed(run);
    ws.runs.set(id, own);
    if (stamp !== undefined) ws.stamps.set(id, stamp);
    batch.push(own);
  }
  return { batch, gone };
});

/**
 * Each of `started` judged and kept: whether anything moved that the store step reads, when each run next changes by the clock alone, and
 * the runs another run's status frees.
 * @param e The engine the runs are judged through.
 * @param ws The working set the runs are kept in.
 * @param judging What the pass keeps of each judgement.
 * @param started The runs to judge.
 */
const judgedEach = Effect.fnUntraced(function* (e: Engine, ws: WorkingSet, judging: ReturnType<typeof judgingOf>, started: readonly Run[]) {
  const home = yield* StoreRoot;
  const listing = openRuns(ws);
  const standing = yield* passStanding(listing, ws.standing);
  ws.stood = standing;
  const read = passRead(home, e, listing, yield* StoreConfig, standing, yield* passRevisions(), ws.views, ws.rest);
  let signal = false;
  let statusMoved = false;
  const wakes = new Map<string, number | null>();
  for (const run of started) {
    const before = ws.advanced.get(run.id);
    const advanced = yield* judged(e, judging, read, run);
    if (advanced === undefined) continue;
    if (before?.status !== advanced.status) statusMoved = true;
    if (advanced.filed.length > 0 || before === undefined || before.inFlight !== advanced.inFlight || before.status !== advanced.status)
      signal = true;
    wakes.set(run.id, advanced.wakeAt ?? null);
  }
  kept(ws, judging);
  const waiters = statusMoved
    ? [...ws.advanced.values()].filter((a) => a.blockers?.some((b) => WAITS_ON_A_RUN.has(b))).map((a) => a.run.id)
    : [];
  return { signal, wakes, waiters };
});

/**
 * The runs of `started` that have ended, at rest and whose status is settled handed to the sweeps (`finishing`), the others taken back.
 * @param ws The working set the runs are kept in.
 * @param judging What the pass keeps of each judgement.
 * @param started The runs judged.
 * @param statusSettled Whether a run's observed status is written as ended.
 */
const finishing = Effect.fnUntraced(function* (
  ws: WorkingSet,
  judging: ReturnType<typeof judgingOf>,
  started: readonly Run[],
  statusSettled: (run: Run) => boolean,
) {
  for (const run of started) {
    const advanced = judging.done.get(run.id);
    if (advanced && statusSettled(run) && runEnded(advanced.status) && advanced.feed.atRest === true) {
      if (!ws.finishing.has(run.id)) {
        ws.finishing.add(run.id);
        yield* finishedSaid(ws, run.id);
      }
    } else ws.finishing.delete(run.id);
  }
});

/**
 * The runs `ids` reconciled: each read from the store (its stamp first, so a write between the two is read as changed next time), those
 * the store no longer has taken out of the working set, those with something filed or called off judged, the rest kept for the step
 * across runs; and the runs judged have their observed status written, whatever the process. A run that has ended and whose status is
 * written is handed to the sweeps (`finishing`) and leaves in the store step.
 * @param e The engine the runs are judged through.
 * @param ws The working set the runs are kept in.
 * @param ids The runs to reconcile.
 * @param verify Whether each run the informer answers is judged afresh too (`WF_VERIFY_REST`).
 */
export const reconciled = Effect.fn('reconciled')(function* (e: Engine, ws: WorkingSet, ids: readonly string[], verify: boolean) {
  const informer = yield* Informer;
  const { batch, gone } = yield* loaded(ws, ids, (id) => {
    if (informer) dropInformed(informer, id);
  });
  const started = batch.filter((run) => hasStarted(run) || run.cancelledAt !== undefined);
  const judging = judgingOf();
  const moved =
    started.length > 0
      ? yield* judgedEach(e, ws, judging, started)
      : { signal: false, wakes: new Map<string, number | null>(), waiters: [] };
  if (started.length > 0 || gone.size > 0) {
    const finished = yield* observed(e, ws, started, judging, verify);
    yield* finishing(ws, judging, started, (run) => finished.has(run.id));
  }
  for (const id of gone) moved.wakes.set(id, null);
  const joins = started.length > 0 ? yield* joinsMoved(ws.runs.values(), started) : [];
  return {
    wakes: moved.wakes,
    waiters: [...new Set([...moved.waiters, ...joins])],
    signal: moved.signal || batch.length > started.length || gone.size > 0,
  } satisfies Reconciled;
});
