/**
 * The run controller's work queue, as pure moves: which runs wait to be reconciled, which are marked as needing it again and which a
 * worker holds, as Kubernetes' client-go workqueue keeps them (`contracts/work-queue.contract.ts`). Its shell, with the timers and the
 * blocking take, is `workqueue.store.ts`. Pure.
 */
import type { QueueMove, QueueState, QueueStepped, WorkQueueStep } from '../../contracts/work-queue.contract.ts';
import type { RetryDelay } from '../../contracts/retry-delay.contract.ts';

export type { QueueMove, QueueState, QueueStepped } from '../../contracts/work-queue.contract.ts';

/** How long a run whose reconcile failed first waits before it is added again. */
export const RETRY_BASE_MS = 1000;

/** The longest a run whose reconcile failed waits before it is added again. */
export const RETRY_MAX_MS = 30000;

/** A queue that holds nothing. */
export const EMPTY_QUEUE = { queued: [], dirty: [], processing: [] } satisfies QueueState as QueueState;

/**
 * The queue after one move, and the key the move handed a worker: what `contracts/work-queue.contract.ts` proves.
 * @param state The queue before the move.
 * @param move A key added, the next key taken, or a key a worker is done with.
 */
export const workQueueStep: WorkQueueStep = (state, move) => {
  if (move.kind === 'add') {
    if (state.dirty.includes(move.key)) return { state, taken: null };
    const dirty = [...state.dirty, move.key];
    if (state.processing.includes(move.key)) return { state: { ...state, dirty }, taken: null };
    return { state: { ...state, dirty, queued: [...state.queued, move.key] }, taken: null };
  }
  if (move.kind === 'take') {
    const [next, ...queued] = state.queued;
    if (next === undefined) return { state, taken: null };
    return {
      state: { queued, dirty: state.dirty.filter((k) => k !== next), processing: [...state.processing, next] },
      taken: next,
    };
  }
  const processing = state.processing.filter((k) => k !== move.key);
  if (state.dirty.includes(move.key)) return { state: { ...state, processing, queued: [...state.queued, move.key] }, taken: null };
  return { state: { ...state, processing }, taken: null };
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
