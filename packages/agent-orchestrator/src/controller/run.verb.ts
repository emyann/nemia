/**
 * The run controller: the daemon's main loop. It owns the Runs and the approved Proposals, and reconciles one run at a time: a work queue
 * of run keys (`workqueue/workqueue.store.ts`) is fed by the writes that name a run (`runOfKey`), by the runtime's feed of tasks (a task
 * names its run, `evictedBy`), and by a backstop that names every run not finished (`RUN_BACKSTOP`); each key taken is one run read and
 * judged (`tickStep`, `tick/reconcile.verb.ts`), and never two reconciles of one run run at once. A key that names no run is the step
 * across runs (`tick/store-step.verb.ts`): the cap's admission, the queue's starts, the pause, the proposals, the inbox and the feed. A
 * write that names no run wakes it. Between two backstops, a store nothing writes to is read
 * not at all.
 *
 * A factory's own row of the definition index written (`isFactoryRow`) names every run not finished, since a session of one at work may be
 * owed its new rules (`tellRules`).
 *
 * Five wakes are not writes of the keyspace. A factory's Secret written says so (`SECRETS_PREFIX`) and names every run not finished,
 * since a
 * step of one may wait for the key. What files or stops a task outside a pass, the programs' beat or a command asked in a run, says so
 * (`ENGINE_MOVED`), so the engine starts or ends it then. A detached session's end reaches it on the runtime's stream of ended task ids
 * (`Engine.ended`), which names the runs that own the tasks, and a look at the live sessions' run files every `LOOK_EVERY` (`Engine.look`)
 * names the same where a message was lost, so a lost message costs that long at most. And each key's next due instant arms one timer for
 * that key (`WorkQueue.armAt`): a step answers, for each key it judged, the instants at which only the clock changes its judgement — a
 * condition's overdue time, an assignee's return, a pause's timeout, a schedule's fire, the runtime's own next move by its clock (a step's
 * deadline, a grace window, a respawn gap, a restart backoff) — and the controller arms the earliest after the step's judgement
 * (`nextWake`), so nothing polls for what is due. A run held by a hold or a wait on another run is woken when a run's status changes, not
 * by a timer. The wakes decide when a key is reconciled and never what its reconcile does: a key woken early or twice reads the store
 * afresh.
 *
 * It is the one writer of each run's status columns (`runStatusesWritten`) and of a proposal's phase. A step that fails with a refusal
 * is said in the log and tried again key by key (each run alone, the step across runs and the engine's tick together), so a run that
 * cannot be read does not hold the others; each key that fails is added again after a wait that doubles on each failure
 * (`addRateLimited`) until one succeeds (`forget`); anything else it dies of ends the loop. A card's start or a schedule's that failed
 * without a refusal is tried again by the step across runs, after the same wait. A step that moved the runtime ticks it again before it
 * ends (`tick/tick.verb.ts`), so the hand-off of a filed task (filed, admitted, started) is one step; one still moving past that is
 * ticked again after the floor.
 *
 * The lease before a step and the daemon's write-down after it are the daemon's own, handed in, so `up` still owns the lease and the log.
 *
 * A verb: it reaches the runtime through the client, by `tickStep` (`tick/tick.verb.ts`); run by `up` (`daemon/up.verb.ts`).
 */
import { Clock, Duration, Effect, PubSub, Schedule, Stream } from 'effect';
import { EngineService } from '../runtime-client.ts';
import { evictedBy } from '../rest/index.ts';
import { ENGINE_MOVED, StoreWrites } from '../pace/pace.store.ts';
import { isFactoryRow } from '../definition-index/definition-index.store.ts';
import { SECRETS_PREFIX } from '../secret/secret.store.ts';
import { RUNSTATUS_PREFIX, runOfKey } from '../runs/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { ENGINE_KEY, STORE_KEY, tickStep, type Pass, type TickOptions, type TickPlan } from '../tick/tick.verb.ts';
import { workingSetOf } from '../tick/working-set.verb.ts';
import { withProposalsPass } from '../apply/pass.verb.ts';
import { makeWorkQueue } from '../workqueue/workqueue.store.ts';
import { delaysOf, nextWake } from '../workqueue/workqueue.ts';

/** How often every run not finished is named again, whatever was written: what the store's writes from another process reach it by. */
const RUN_BACKSTOP: Duration.Input = '30 seconds';

/** The least time between the end of one step and the start of the next, so a burst of writes is one step. */
const RUN_FLOOR: Duration.Input = '250 millis';

/** How often the runtime looks at the live sessions' run files, so a session's end whose message was lost is acted on within this long. */
const LOOK_EVERY: Duration.Input = '5 seconds';

/**
 * Whether a card's start or a schedule's failed without a refusal: the step across runs tries it again after a wait that doubles, since
 * nothing is written when only the cause clears.
 * @param pass What the pass did and read.
 */
const startsFailed = (pass: Pass) =>
  (pass.queue !== undefined && 'failed' in pass.queue) || (pass.scheduled !== undefined && 'failed' in pass.scheduled);

/** The prefixes whose writes wake nothing: what this controller writes itself, and what no decision reads. */
const QUIET = [RUNSTATUS_PREFIX];

/** The run controller's work queue: what `makeWorkQueue` makes. */
type Queue = Effect.Success<ReturnType<typeof makeWorkQueue>>;

/**
 * The keys taken, stepped together once and, where that fails, each run alone and the step across runs and the engine's tick together,
 * so a run that cannot be read waits on its own and the runs batched with it are reconciled. Each key stepped is forgotten and done, each
 * key that failed is added again after the wait its failures call for, and each step that went through is reported (`afterPass`).
 * Answers whether a step failed, which leaves the loop with no floor to wait, as a failed step always did.
 * @param queue The queue the keys were taken from.
 * @param given What each step is given.
 * @param afterPass Run after each step, given what the step did.
 * @param keys The keys taken together.
 */
const keysStepped = Effect.fnUntraced(function* (
  queue: Queue,
  given: TickOptions,
  afterPass: (pass: Pass) => Effect.Effect<void>,
  keys: readonly string[],
) {
  const isRun = (k: string) => k !== STORE_KEY && k !== ENGINE_KEY;
  const stepOf = (these: readonly string[]) => {
    const plan = { ids: these.filter(isRun), engine: these.includes(ENGINE_KEY), store: these.includes(STORE_KEY) } satisfies TickPlan;
    return Effect.map(Effect.result(withProposalsPass(tickStep(given, plan))), (stepped) => ({ plan, stepped }));
  };
  const done = (these: readonly string[], success: Effect.Success<ReturnType<typeof tickStep>>) =>
    Effect.gen(function* () {
      const { pass, judgedAt, wakes, waiters, named, moved } = success;
      const failing = startsFailed(pass);
      for (const key of these) {
        if (!(failing && key === STORE_KEY)) yield* queue.forget(key);
        yield* queue.done(key);
      }
      yield* afterPass(pass);
      const now = yield* Clock.currentTimeMillis;
      for (const [key, instants] of wakes) yield* queue.armAt(key, nextWake(delaysOf(instants, judgedAt, now)));
      yield* queue.addAll([...waiters, ...named]);
      if (failing) yield* queue.addRateLimited(STORE_KEY);
      if (moved) yield* queue.addAfter(ENGINE_KEY, RUN_FLOOR);
    });
  const refused = (these: readonly string[], message: string) =>
    Effect.gen(function* () {
      yield* Effect.logWarning(`the run controller's step failed, and its ${these.length} key(s) are tried again after a wait: ${message}`);
      for (const key of these) yield* Effect.andThen(queue.addRateLimited(key), queue.done(key));
    });
  const whole = yield* stepOf(keys);
  if (whole.stepped._tag === 'Success') {
    yield* done(keys, whole.stepped.success);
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
    if (alone.stepped._tag === 'Success') yield* done(part, alone.stepped.success);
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
 * @param options What each step is given (`TickOptions`: the repository, the quota, the disk and the readiness it reads).
 * @param beforePass Run before each step; its failure ends the loop (the daemon's check that it still holds the store).
 * @param afterPass Run after each step, given what the step did (the daemon's write-down).
 */
export const runController = <E>(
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
              else if (name === ENGINE_MOVED) yield* queue.add(ENGINE_KEY);
              else if (name.startsWith(SECRETS_PREFIX) || isFactoryRow(name)) yield* everyRun;
              else if (name.startsWith('/registry/') && !QUIET.some((p) => name.startsWith(p))) yield* queue.add(STORE_KEY);
            }),
          ),
        );
      yield* Effect.forkScoped(Effect.forever(Effect.sleep(RUN_BACKSTOP).pipe(Effect.andThen(everyRun))));
      const woken = (taskIds: readonly string[]) =>
        Effect.andThen(queue.addAll([...evictedBy(taskIds, new Set(ws.runs.keys())), ENGINE_KEY]), Effect.void);
      yield* Effect.forkScoped(
        Stream.runForEach(e.ended(), (taskId) => woken([taskId])).pipe(
          Effect.catch((refused) =>
            Effect.logWarning(
              `a session's end is not heard on the runtime's stream, so the look at the live sessions every ${Duration.toSeconds(Duration.fromInputUnsafe(LOOK_EVERY))} s finds it: ${refused.message}`,
            ),
          ),
        ),
      );
      yield* Effect.forkScoped(
        Effect.repeat(
          e.look().pipe(
            Effect.flatMap((looked) => (looked.ended.length > 0 ? woken(looked.ended) : Effect.void)),
            Effect.catch((err) => Effect.logWarning(`the look at the live sessions failed, and is made again: ${err.message}`)),
          ),
          Schedule.spaced(LOOK_EVERY),
        ),
      );
      const floor = Duration.toMillis(Duration.fromInputUnsafe(RUN_FLOOR));
      return yield* Effect.forever(
        Effect.gen(function* () {
          const keys = yield* takeAll;
          const began = yield* Clock.currentTimeMillis;
          yield* beforePass;
          if (yield* keysStepped(queue, given, afterPass, keys)) return;
          const left = floor - ((yield* Clock.currentTimeMillis) - began);
          if (left > 0) yield* Effect.sleep(left);
        }),
      );
    }),
  );
