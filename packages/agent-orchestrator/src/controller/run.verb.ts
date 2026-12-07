/**
 * The run controller: the daemon's main loop. It owns the Runs and the approved Proposals, and reconciles one run at a time: a work queue
 * of run keys (`workqueue/workqueue.store.ts`) is fed by the writes that name a run (`runOfKey`), by the runtime's feed of tasks (a task
 * names its run, `evictedBy`), and by a backstop that names every run not finished (`RUN_BACKSTOP`); each key taken is one run read and
 * judged (`tickStep`, `tick/reconcile.verb.ts`), and never two reconciles of one run run at once. A key that names no run is the step
 * across runs (`tick/store-step.verb.ts`): the cap's admission, the queue's starts, the pause, the proposals, the inbox and the feed. A
 * write that names no run wakes it, and so does a sweep that settled a run's due. Between two backstops, a store nothing writes to is read
 * not at all.
 *
 * It is the one writer of each run's status record (`/registry/runstatus/<id>`) and of a proposal's phase. A step that fails with a refusal
 * is said in the log and tried again key by key (each run alone, the step across runs and the engine's tick together), so a run that
 * cannot be read does not hold the others; each key that fails is added again after a wait that doubles on each failure
 * (`addRateLimited`) until one succeeds (`forget`); anything else it dies of ends the loop. The runs a person's hold, an assignee or a
 * wait keeps from rest come back after the daemon's interval (`nemia up [ms]`, `DEFAULT_EVERY_MS`), since nothing writes when only the
 * clock moves them. A step that moved the
 * runtime — it filed, admitted or acted (`passMoved`) — ticks it again at once, after the floor, so the hand-off of a filed task (filed,
 * admitted, started, a step each) takes the floor between steps, not the backstop; and while any task of the runtime is not settled it
 * ticks every interval, which names the runs whose tasks moved.
 *
 * The lease before a step and the daemon's write-down after it are the daemon's own, handed in, so `up` still owns the lease and the log.
 *
 * A verb: it reaches the runtime through the client, by `tickStep` (`tick/tick.verb.ts`); run by `up` (`daemon/up.verb.ts`).
 */
import { Clock, Duration, Effect, PubSub } from 'effect';
import type { PassMovedOf, PassMoves } from '../../contracts/pass-moved.contract.ts';
import { EngineService } from '../runtime-client.ts';
import { StoreWrites } from '../pace/pace.store.ts';
import { AUDITEVENTS_PREFIX, OPENRUNS_PREFIX, OPEN_MARKS_BUILT, RUNSTATUS_PREFIX, runOfKey } from '../runs/run-keys.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { tickStep, type Pass, type TickOptions, type TickPlan } from '../tick/tick.verb.ts';
import { workingSetOf } from '../tick/working-set.verb.ts';
import { withProposalsPass } from '../apply/pass.verb.ts';
import { makeWorkQueue } from '../workqueue/workqueue.store.ts';

/**
 * Whether the run controller ticks the runtime again at once, after its floor: what `contracts/pass-moved.contract.ts` proves.
 * @public
 */
export const passMoved: PassMovedOf = ({ actions, admitted, filed, paused }) => actions > 0 || filed > 0 || (admitted > 0 && !paused);

/** How often every run not finished is named again, whatever was written: what the store's writes from another process reach it by. */
const RUN_BACKSTOP: Duration.Input = '30 seconds';

/** The least time between the end of one step and the start of the next, so a burst of writes is one step. */
const RUN_FLOOR: Duration.Input = '1 second';

/** The key that asks the step across runs: no run has it, since a run's key is its id. */
const STORE_KEY = '~store';

/** The key that asks the runtime's own tick. */
const ENGINE_KEY = '~engine';

/**
 * What a pass moved, as `passMoved` reads it: the runtime's actions and admitted tasks, the tasks the runs filed, and whether the store
 * was paused.
 * @param pass What the pass did and read.
 */
const movesOf = (pass: Pass) =>
  ({
    actions: pass.runtime?.actions ?? 0,
    admitted: pass.runtime?.admitted ?? 0,
    filed: pass.runs.reduce((n, r) => n + r.filed.length, 0),
    paused: pass.pause !== undefined,
  }) satisfies PassMoves;

/**
 * Whether a card's start or a schedule's failed without a refusal: the step across runs tries it again after the daemon's interval, since
 * nothing is written when only the cause clears.
 * @param pass What the pass did and read.
 */
const startsFailed = (pass: Pass) =>
  (pass.queue !== undefined && 'failed' in pass.queue) || (pass.scheduled !== undefined && 'failed' in pass.scheduled);

/** The prefixes whose writes wake nothing: what this controller writes itself, and what no decision reads. */
const QUIET = [RUNSTATUS_PREFIX, AUDITEVENTS_PREFIX, OPENRUNS_PREFIX, OPEN_MARKS_BUILT];

/** The run controller's work queue: what `makeWorkQueue` makes. */
type Queue = Effect.Success<ReturnType<typeof makeWorkQueue>>;

/**
 * The keys taken, stepped together once and, where that fails, each run alone and the step across runs and the engine's tick together,
 * so a run that cannot be read waits on its own and the runs batched with it are reconciled. Each key stepped is forgotten and done, each
 * key that failed is added again after the wait its failures call for, and each step that went through is reported (`afterPass`).
 * Answers whether a step failed, which leaves the loop with no floor to wait, as a failed step always did.
 * @param queue The queue the keys were taken from.
 * @param given What each step is given.
 * @param every The daemon's interval.
 * @param afterPass Run after each step, given what the step did.
 * @param keys The keys taken together.
 */
const keysStepped = Effect.fnUntraced(function* (
  queue: Queue,
  given: TickOptions,
  every: Duration.Input,
  afterPass: (pass: Pass) => Effect.Effect<void>,
  keys: readonly string[],
) {
  const isRun = (k: string) => k !== STORE_KEY && k !== ENGINE_KEY;
  const stepOf = (these: readonly string[]) => {
    const plan = { ids: these.filter(isRun), engine: these.includes(ENGINE_KEY), store: these.includes(STORE_KEY) } satisfies TickPlan;
    return Effect.map(Effect.result(withProposalsPass(tickStep(given, plan))), (stepped) => ({ plan, stepped }));
  };
  const done = (these: readonly string[], plan: TickPlan, success: Effect.Success<ReturnType<typeof tickStep>>) =>
    Effect.gen(function* () {
      const { pass, again, unsettled } = success;
      for (const key of these) yield* Effect.andThen(queue.forget(key), queue.done(key));
      yield* afterPass(pass);
      for (const id of again) yield* queue.addAfter(id, every);
      if (startsFailed(pass)) yield* queue.addAfter(STORE_KEY, every);
      if (passMoved(movesOf(pass))) yield* queue.addAfter(ENGINE_KEY, RUN_FLOOR);
      else if (plan.engine && unsettled) yield* queue.addAfter(ENGINE_KEY, every);
    });
  const refused = (these: readonly string[], message: string) =>
    Effect.gen(function* () {
      yield* Effect.logWarning(`the run controller's step failed, and its ${these.length} key(s) are tried again after a wait: ${message}`);
      for (const key of these) yield* Effect.andThen(queue.addRateLimited(key), queue.done(key));
    });
  const whole = yield* stepOf(keys);
  if (whole.stepped._tag === 'Success') {
    yield* done(keys, whole.plan, whole.stepped.success);
    return false;
  }
  const others = keys.filter((k) => !isRun(k));
  const parts = [...keys.filter(isRun).map((k) => [k]), ...(others.length > 0 ? [others] : [])];
  if (parts.length === 1) {
    yield* refused(keys, whole.stepped.failure.message);
    return true;
  }
  let failed = false;
  for (const part of parts) {
    const alone = yield* stepOf(part);
    if (alone.stepped._tag === 'Success') yield* done(part, alone.plan, alone.stepped.success);
    else {
      failed = true;
      yield* refused(part, alone.stepped.failure.message);
    }
  }
  return failed;
});

/**
 * The run controller, for as long as it runs: `beforePass`, a step over the keys taken, `afterPass` on what it did, then the next keys.
 * It ends when `beforePass` fails.
 * @param every The daemon's interval: how long a run kept from rest by the clock, and an unsettled runtime, wait before they are named
 * again.
 * @param options What each step is given (`TickOptions`: the repository, the quota, the disk and the readiness it reads).
 * @param beforePass Run before each step; its failure ends the loop (the daemon's check that it still holds the store).
 * @param afterPass Run after each step, given what the step did (the daemon's write-down).
 */
export const runController = <E>(
  every: Duration.Input,
  options: TickOptions,
  beforePass: Effect.Effect<void, E>,
  afterPass: (pass: Pass) => Effect.Effect<void>,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      const e = yield* EngineService;
      const ws = options.workingSet ?? workingSetOf(e);
      const given: TickOptions = { ...options, workingSet: ws };
      const queue = yield* makeWorkQueue();
      const door = (yield* RunDoor).runs;
      const writesHub = yield* StoreWrites;
      const writes = writesHub === undefined ? undefined : yield* PubSub.subscribe(writesHub);
      const settledHub = ws.settled;
      const settled = settledHub === undefined ? undefined : yield* PubSub.subscribe(settledHub);
      const everyRun = Effect.gen(function* () {
        yield* queue.addAll([...new Set([...(yield* door.opened()), ...ws.runs.keys()]), STORE_KEY, ENGINE_KEY]);
      });
      const takeAll = Effect.gen(function* () {
        const first = yield* queue.take;
        if (first === undefined) return yield* Effect.interrupt;
        const keys = [first];
        for (;;) {
          if ((yield* queue.waiting).length === 0) break;
          const next = yield* queue.take;
          if (next === undefined) break;
          keys.push(next);
        }
        return keys;
      });
      yield* everyRun;
      if (writes)
        yield* Effect.forkScoped(
          Effect.forever(
            Effect.gen(function* () {
              const name = yield* PubSub.take(writes);
              const run = runOfKey(name);
              if (run !== null) yield* queue.add(run);
              else if (name.startsWith('/registry/') && !QUIET.some((p) => name.startsWith(p))) yield* queue.add(STORE_KEY);
            }),
          ),
        );
      if (settled) yield* Effect.forkScoped(Effect.forever(Effect.andThen(PubSub.take(settled), queue.add(STORE_KEY))));
      yield* Effect.forkScoped(Effect.forever(Effect.sleep(RUN_BACKSTOP).pipe(Effect.andThen(everyRun))));
      const floor = Duration.toMillis(Duration.fromInputUnsafe(RUN_FLOOR));
      return yield* Effect.forever(
        Effect.gen(function* () {
          const keys = yield* takeAll;
          const began = yield* Clock.currentTimeMillis;
          yield* beforePass;
          if (yield* keysStepped(queue, given, every, afterPass, keys)) return;
          const left = floor - ((yield* Clock.currentTimeMillis) - began);
          if (left > 0) yield* Effect.sleep(left);
        }),
      );
    }),
  );
