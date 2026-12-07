/**
 * The run controller's work queue, as pure moves: which runs wait to be reconciled, which are marked as needing it again and which a
 * worker holds, as Kubernetes' client-go workqueue keeps them (`contracts/work-queue.contract.ts`). Its shell, with the timers and the
 * blocking take, is `workqueue.store.ts`. Pure.
 */
import { invariant } from '@emyann/tsverify';
import type { QueueState, WorkQueueStep } from '../../contracts/work-queue.contract.ts';
import type { AddKey, DoneKey, TakeKey, Without } from '../../contracts/work-queue-moves.contract.ts';
import type { RetryDelay } from '../../contracts/retry-delay.contract.ts';
import type { NextWake } from '../../contracts/next-wake.contract.ts';

export type { QueueMove, QueueState } from '../../contracts/work-queue.contract.ts';

/** How long a run whose reconcile failed first waits before it is added again. */
export const RETRY_BASE_MS = 1000;

/** The longest a run whose reconcile failed waits before it is added again. */
export const RETRY_MAX_MS = 30000;

/** A queue that holds nothing. */
export const EMPTY_QUEUE = { queued: [], dirty: [], processing: [] } satisfies QueueState as QueueState;

/**
 * The keys without `key`: what `contracts/work-queue-moves.contract.ts` proves.
 * @param keys The keys.
 * @param key The key to leave out.
 * @public
 */
export const without: Without = (keys, key) => keys.filter((k) => k !== key);

/**
 * The queue after a key is added: marked, and queued unless it was marked already or a worker holds it: what
 * `contracts/work-queue-moves.contract.ts` proves.
 * @param state The queue before the add.
 * @param key The key added.
 * @public
 */
export const addKey: AddKey = (state, key) => {
  if (state.dirty.includes(key)) return state;
  const dirty = [...state.dirty, key];
  if (state.processing.includes(key)) return { ...state, dirty };
  return { ...state, dirty, queued: [...state.queued, key] };
};

/**
 * The queue after the next key is taken: the head leaves the queue and the marks and is held, and nothing changes where none waits:
 * what `contracts/work-queue-moves.contract.ts` proves.
 * @param state The queue before the take.
 * @public
 */
export const takeKey: TakeKey = (state) => {
  const [next, ...queued] = state.queued;
  if (next === undefined) return { state, taken: null };
  return {
    state: { queued, dirty: without(state.dirty, next), processing: [...state.processing, next] },
    taken: next,
  };
};

/**
 * The queue after a worker is done with a key: no longer held, and queued again where it was marked meanwhile: what
 * `contracts/work-queue-moves.contract.ts` proves.
 * @param state The queue before the done.
 * @param key The key the worker held.
 * @public
 */
export const doneKey: DoneKey = (state, key) => {
  const processing = without(state.processing, key);
  if (state.dirty.includes(key)) return { ...state, processing, queued: [...state.queued, key] };
  return { ...state, processing };
};

/**
 * The queue after one move, and the key the move handed a worker: what `contracts/work-queue.contract.ts` proves.
 * @param state The queue before the move.
 * @param move A key added, the next key taken, or a key a worker is done with.
 */
export const workQueueStep: WorkQueueStep = (state, move) => {
  if (move.kind === 'add') return { state: addKey(state, move.key), taken: null };
  if (move.kind === 'take') return takeKey(state);
  return { state: doneKey(state, move.key), taken: null };
};

/**
 * How long until a key is woken by the clock alone: the delay to the earliest of `instants` that fall after `judgedAt` (the step already
 * acted on the others), or none where none does; zero where that instant fell between the judgement and `now`. What
 * `contracts/next-wake.contract.ts` proves.
 * @param instants The moments, in milliseconds since the epoch, at which the key's judgement changes with nothing written.
 * @param judgedAt When the step that found them judged, in milliseconds since the epoch.
 * @param now When the controller arms, in milliseconds since the epoch.
 */
export const nextWake: NextWake = (instants, judgedAt, now) => {
  let earliest = -1;
  for (const at of instants) {
    invariant(() => earliest === -1 || earliest > judgedAt);
    invariant((i) => (earliest < 0) === !instants.slice(0, i).some((a) => a > judgedAt));
    invariant((i) => earliest < 0 || instants.slice(0, i).every((a) => a <= judgedAt || earliest <= a));
    invariant((i) => earliest < 0 || instants.slice(0, i).some((a) => a > judgedAt && earliest === a));
    if (at > judgedAt && (earliest < 0 || at < earliest)) earliest = at;
  }
  if (earliest < 0) return null;
  return earliest > now ? earliest - now : 0;
};

/**
 * How long a run waits before it is added again after it has failed `failures` times before: the base doubled for each, and no longer than
 * the cap (`contracts/retry-delay.contract.ts`).
 * @param failures How many times the run's reconcile failed before this wait.
 * @param baseMs The wait after no failure before.
 * @param maxMs The longest wait.
 */
export const retryDelay: RetryDelay = (failures, baseMs, maxMs) => {
  const wait = baseMs * (1 << Math.min(failures, 20));
  return wait < maxMs ? wait : maxMs;
};
