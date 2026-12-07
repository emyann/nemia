/**
 * The run controller's work queue, in process memory: the keys of the runs to reconcile, kept as Kubernetes' client-go workqueue keeps
 * its items. Each move is `workQueueStep` (`workqueue.ts`, proved by `contracts/work-queue.contract.ts`); what this adds is a take that
 * waits for a key, a key added after a delay, and a key added again after a failure, the wait longer for each failure (`retryDelay`)
 * until the key is forgotten. A store: it keeps its state in the process and reads no file.
 */
import { Deferred, Duration, Effect, FiberMap } from 'effect';
import { EMPTY_QUEUE, RETRY_BASE_MS, RETRY_MAX_MS, retryDelay, workQueueStep, type QueueMove, type QueueState } from './workqueue.ts';

/** A work queue of run keys: what `makeWorkQueue` answers. */
type WorkQueue = {
  /** Marks a key as needing a reconcile; a key already marked is not queued twice, and one a worker holds waits for its `done`. */
  add: (key: string) => Effect.Effect<void>;
  /** Marks each key as needing a reconcile, all before a waiting take is woken: what is added together is taken together. */
  addAll: (keys: readonly string[]) => Effect.Effect<void>;
  /** The key that has waited longest, held by the caller until it calls `done`; waits for one; undefined once the queue is shut down. */
  take: Effect.Effect<string | undefined>;
  /** Says that the worker is done with a key it took: a key added while it was held is queued again. */
  done: (key: string) => Effect.Effect<void>;
  /** Adds a key once `delay` has passed. */
  addAfter: (key: string, delay: Duration.Input) => Effect.Effect<void>;
  /**
   * Holds one timer for a key, which adds it once `delay` milliseconds have passed: a number replaces the key's timer, null takes it back.
   * A key's timer is armed by every step that judges it, so what the clock alone changes wakes it at that instant and no poll does.
   */
  armAt: (key: string, delay: number | null) => Effect.Effect<void>;
  /** The keys holding a timer that has not fired. */
  armed: Effect.Effect<readonly string[]>;
  /** Adds a key after the wait its failures so far call for (`retryDelay`), and counts one more failure. */
  addRateLimited: (key: string) => Effect.Effect<void>;
  /** Clears a key's failures: its next failure waits the base again. It does not end the worker's hold on the key (`done`). */
  forget: (key: string) => Effect.Effect<void>;
  /** How many times a key was added after a failure and not forgotten since. */
  failures: (key: string) => Effect.Effect<number>;
  /** The keys marked as needing a reconcile and not yet taken, in the order they will be taken. */
  waiting: Effect.Effect<readonly string[]>;
  /** Ends the queue: every take answers undefined and an add is ignored, as client-go's queue does when shut down. */
  shutdown: Effect.Effect<void>;
};

/**
 * A work queue, its delayed adds run in the scope it is made in, which ends them with the queue.
 * @param base How long the first failure of a key waits before it is added again.
 * @param max The longest a failed key waits.
 */
export const makeWorkQueue = (base: number = RETRY_BASE_MS, max: number = RETRY_MAX_MS) =>
  Effect.gen(function* () {
    const scope = yield* Effect.scope;
    let state: QueueState = EMPTY_QUEUE;
    let down = false;
    let waiters: Deferred.Deferred<void>[] = [];
    const failed = new Map<string, number>();
    const timers = yield* FiberMap.make<string>();
    const wake = Effect.suspend(() => {
      const woken = waiters;
      waiters = [];
      return Effect.forEach(woken, (w) => Deferred.succeed(w, undefined), { discard: true });
    });
    const move = (m: QueueMove) =>
      Effect.sync(() => {
        const stepped = workQueueStep(state, m);
        state = stepped.state;
        return stepped.taken;
      });
    const add = (key: string) => Effect.suspend(() => (down ? Effect.void : Effect.andThen(move({ kind: 'add', key }), wake)));
    const addAll = (keys: readonly string[]) =>
      Effect.suspend(() => {
        if (down) return Effect.void;
        for (const key of keys) state = workQueueStep(state, { kind: 'add', key }).state;
        return wake;
      });
    const take: Effect.Effect<string | undefined> = Effect.suspend(() => {
      if (down) return Effect.succeed(undefined);
      if (state.queued.length === 0) {
        const waiter = Deferred.makeUnsafe<void>();
        waiters.push(waiter);
        return Effect.andThen(Deferred.await(waiter), take);
      }
      return Effect.map(move({ kind: 'take' }), (taken) => taken ?? undefined);
    });
    const addAfter = (key: string, delay: Duration.Input) =>
      Effect.sleep(delay).pipe(Effect.andThen(add(key)), Effect.forkIn(scope), Effect.asVoid);
    const armAt = (key: string, delay: number | null) =>
      delay === null
        ? FiberMap.remove(timers, key)
        : FiberMap.run(timers, key)(Effect.sleep(delay).pipe(Effect.andThen(add(key)))).pipe(Effect.asVoid);
    yield* Effect.addFinalizer(() =>
      Effect.suspend(() => {
        down = true;
        return wake;
      }),
    );
    return {
      add,
      addAll,
      take,
      done: (key) => Effect.andThen(move({ kind: 'done', key }), wake),
      addAfter,
      armAt,
      armed: Effect.sync(() => [...timers].map(([key]) => key)),
      addRateLimited: (key) =>
        Effect.suspend(() => {
          const before = failed.get(key) ?? 0;
          failed.set(key, before + 1);
          return addAfter(key, retryDelay(before, base, max));
        }),
      forget: (key) => Effect.sync(() => void failed.delete(key)),
      failures: (key) => Effect.sync(() => failed.get(key) ?? 0),
      waiting: Effect.sync(() => state.queued),
      shutdown: Effect.suspend(() => {
        down = true;
        return wake;
      }),
    } satisfies WorkQueue;
  });
