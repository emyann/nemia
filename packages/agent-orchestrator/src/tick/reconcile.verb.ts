/**
 * The reconcile of runs: each run a key names read from the store as it is now, judged once (`advancePass`) and the judgement kept in the
 * working set (`working-set.verb.ts`). It reads the run's present state and acts on that alone, so it is right however it was woken, and
 * right after a restart with nothing in memory. A verb, reaching the runtime through the client (`runtime-client.ts`).
 *
 * A run whose record is gone leaves the working set and is said gone, to the feed, the informer and the observed status. A run with
 * nothing filed that no one called off is only kept: the step across runs judges it under the cap (`store-step.verb.ts`). Every other run
 * is advanced with a `PassRead` over the working set, then judged as the api serves it (the informer) and its observed status written
 * (`runStatusesObserved`), which this controller alone writes. A run finished and owed nothing more leaves the working set there
 * (`leavesWorkingSet`, in the store step), its open mark closed.
 */
import { Cause, Data, Effect, Exit } from 'effect';
import { over, unreadableJournal, type Engine } from '../runtime-client.ts';
import type { RunSlot } from '../cap/cap.ts';
import { passRead, type PassRead } from '../cap/cap.verb.ts';
import { passRevisions } from '../revisions/pin.verb.ts';
import { StoreConfig } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { unloadedFolder } from '../steps/steps.ts';
import { hasStarted } from '../wait/wait.ts';
import { runOver } from '../run-ending/run-ending.ts';
import { passStanding, standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { dropInformed, Informer, informedJudgements, informerReadNow, keptStatus, type InformerMemo } from '../rest/informer.verb.ts';
import { judgementOfRead, type ProgramsHeld, sameJudgement } from '../summary/judgement.verb.ts';
import { runStatusesObserved } from '../run-status/run-status.verb.ts';
import { advancePass, type Advanced } from './advance.verb.ts';
import type { RunRead } from './told.verb.ts';
import { dropped, finishedSaid, openRuns, type UnjudgedWhy, type WorkingSet } from './working-set.verb.ts';

/**
 * Why a run was left unjudged: a read of one of its tasks' journals was refused (`unreadableJournal`), in the runtime's words, `by` the
 * `journal`; or it froze no workflow and its folder does not load (`unloadedFolder`), in the refusal's words, `by` the `folder`.
 */
class Unjudged extends Data.TaggedError('Unjudged')<UnjudgedWhy> {}

/** What a batch of judgements holds so far: each run advanced, each run left unjudged with why, and the reads the informer judges by. */
export type Judging = {
  done: Map<string, Advanced>;
  unjudged: Map<string, UnjudgedWhy>;
  /**
   * The read of each run advanced without acting, which the informer's judgement of it is made off (`judgementOfRead`): kept only where
   * there is an informer.
   */
  reads?: Map<string, RunRead>;
};

/**
 * An empty `Judging`, which keeps the runs' reads only where the process keeps an informer.
 * @param informer The informer the process keeps, if any.
 */
export const judgingOf = (informer: InformerMemo | undefined) =>
  ({ done: new Map(), unjudged: new Map(), ...(informer ? { reads: new Map() } : {}) }) satisfies Judging;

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
 * One run of `pass`'s listing judged into `judging` (`advancePass`), and what it was judged: undefined when a read of its journal was
 * refused or its unfrozen folder does not load, the run then left unjudged with why (`Unjudged`). A run judged gives the event loop up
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
      if (judging.reads && !acted) judging.reads.set(run.id, read);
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
 * Each run of `runs` judged as the api serves it (`informedJudgements`), once the batch has advanced it, and kept in this process's
 * informer for the requests that read it: a run the batch left unjudged leaves it. Where the process keeps an informer, then each run's
 * observed status is written where it differs from the record (`runStatusesObserved`), the record of a run `gone` removed. Answers
 * what the informer holds of each run now.
 * @param e The engine the runs are judged through.
 * @param informer The informer the process keeps.
 * @param ws The working set, whose open runs are the listing the judgements read.
 * @param runs The runs the batch judged.
 * @param judging What the batch judged.
 * @param verify Whether each run the informer answers is judged afresh too (`WF_VERIFY_REST`).
 * @param gone The runs the store no longer has.
 */
export const informedAndObserved = Effect.fn('informedAndObserved')(function* (
  e: Engine,
  informer: InformerMemo,
  ws: WorkingSet,
  runs: readonly Run[],
  { unjudged, reads }: Judging,
  verify: boolean,
  gone: ReadonlySet<string>,
) {
  const home = yield* StoreRoot;
  const git = standingReader(yield* standingSnapshot());
  const listing = openRuns(ws);
  const read = yield* informerReadNow(
    e,
    informer,
    verify,
    git,
    sameJudgement,
    runs.map((run) => run.id),
  );
  const programs: ProgramsHeld = {};
  for (const run of runs) if (unjudged.has(run.id)) read.drop(run);
  const informed = yield* informedJudgements(
    e,
    home,
    runs.filter((run) => !unjudged.has(run.id)),
    read,
    git,
    () => listing,
    (run) => {
      const own = reads?.get(run.id);
      return own === undefined ? Effect.succeed(undefined) : judgementOfRead(e, home, run, own, git, () => listing, programs);
    },
  );
  yield* runStatusesObserved(e, informer, runs, informed.runs, Date.now(), gone).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`the runs' observed status was not recorded on this pass: ${Cause.pretty(cause)}`)),
  );
  return informed;
});

/**
 * What a reconcile of a batch of runs tells the controller: when each run judged next changes by the clock alone, which runs another's
 * status frees, and whether the store step is due.
 */
export type Reconciled = {
  /**
   * Each run judged, by id, and the first moment only the clock changes its judgement (`Advanced.wakeAt`), null where none stands: the
   * controller arms the run's timer at it, or takes the timer back.
   */
  wakes: Map<string, number | null>;
  /**
   * Where a run's status changed, the runs of the working set held out of rest by a hold or a wait on another run (`hold`, `waiting`),
   * which only another run's status lifts: the controller reconciles them, so they come back at once and not by the clock.
   */
  waiters: string[];
  /** Whether something moved that the store step reads: a run filed, finished, started or changed in flight, or one waits under the cap. */
  signal: boolean;
};

/** The blockers of rest that only another run's status lifts: what a reconcile wakes the runs held by when a status changes. */
const WAITS_ON_A_RUN = new Set(['hold', 'waiting']);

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
    ws.runs.set(id, run);
    if (stamp !== undefined) ws.stamps.set(id, stamp);
    batch.push(run);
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
  const read = passRead(home, e, listing, yield* StoreConfig, standing, yield* passRevisions());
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
 * The runs of `started` that are over, at rest and whose status is settled handed to the sweeps (`finishing`), the others taken back.
 * @param ws The working set the runs are kept in.
 * @param judging What the pass keeps of each judgement.
 * @param started The runs judged.
 * @param statusSettled Whether a run's observed status is written as finished.
 */
const finishing = Effect.fnUntraced(function* (
  ws: WorkingSet,
  judging: ReturnType<typeof judgingOf>,
  started: readonly Run[],
  statusSettled: (run: Run) => boolean,
) {
  for (const run of started) {
    const advanced = judging.done.get(run.id);
    if (advanced && statusSettled(run) && runOver(advanced.status) && advanced.feed.atRest === true) {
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
 * across runs; and where the process keeps an informer, the runs judged laid on it with their observed status written. A run
 * finished whose status is written is handed to the sweeps (`finishing`) and leaves in the store step once they have done.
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
  const judging = judgingOf(informer);
  const moved =
    started.length > 0
      ? yield* judgedEach(e, ws, judging, started)
      : { signal: false, wakes: new Map<string, number | null>(), waiters: [] };
  if (informer && (started.length > 0 || gone.size > 0)) {
    const informed = yield* informedAndObserved(e, informer, ws, started, judging, verify, gone);
    yield* finishing(ws, judging, started, (run) => {
      const one = informed.runs.get(run.id);
      return one !== undefined && 'judgement' in one && keptStatus(informer, run.id, one.judgement)?.finished === true;
    });
  } else if (!informer) yield* finishing(ws, judging, started, () => true);
  for (const id of gone) moved.wakes.set(id, null);
  return {
    wakes: moved.wakes,
    waiters: moved.waiters,
    signal: moved.signal || batch.length > started.length || gone.size > 0,
  } satisfies Reconciled;
});
