/**
 * The work queue's three moves, each on its own (agent-orchestrator, src/workqueue/workqueue.ts, `addKey`, `takeKey`, `doneKey`): the
 * queue's shape is kept by each, so `work-queue.contract.ts`'s one step over a move leans on these and asks the solver only of the
 * dispatch. A law over one move is a smaller question than the same law over the three, which a solver cannot answer for arrays.
 * `QueueState` is `work-queue.contract.ts`'s: a key waits at most once in `queued`, every queued key is marked in `dirty`, and no key
 * is both queued and held in `processing`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { QueueState } from './work-queue.contract.ts';

const has = (xs: readonly string[], key: string) => xs.includes(key);

/** The queue's shape: every queued key marked, and no key both queued and held by a worker. */
const shaped = (s: QueueState) => s.queued.every((k) => has(s.dirty, k)) && s.queued.every((k) => !has(s.processing, k));

const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => b[i] === k);

const withoutSpec = spec<(keys: readonly string[], key: string) => readonly string[]>({
  ensures: {
    dropsTheKey: {
      description: 'The key is no longer among the keys',
      condition: ({ input: [, key], output }) => !has(output, key),
    },
    onlyTheKeys: {
      description: 'No key appears that was not among the keys',
      condition: ({ input: [keys], output }) => output.every((k) => has(keys, k)),
    },
    keepsTheOthers: {
      description: 'Every other key stays',
      condition: ({ input: [keys, key], output }) => keys.every((k) => k === key || has(output, k)),
    },
  },
});

/** `without`'s type, which `src/workqueue/workqueue.ts` takes. */
export type Without = Implementation<typeof withoutSpec>;

const addKeySpec = spec<(state: QueueState, key: string) => QueueState>({
  requires: ({ input: [s, key] }) => shaped(s) && s.queued.filter((k) => k === key).length <= 1,
  ensures: {
    staysShaped: {
      description: 'An add leaves every queued key marked and no key both queued and held',
      condition: ({ output }) => shaped(output),
    },
    queuesOnlyTheKey: {
      description: 'An add leaves the queue as it was, or with its key at the end and not before: a key waits at most once',
      condition: ({ input: [s, key], output }) =>
        sameKeys(output.queued, s.queued) || (sameKeys(output.queued, [...s.queued, key]) && !has(s.queued, key)),
    },
    marksTheKey: {
      description: 'An add marks its key as needing a reconcile',
      condition: ({ input: [, key], output }) => has(output.dirty, key),
    },
    leavesTheHeld: {
      description: 'An add changes no key a worker holds',
      condition: ({ input: [s], output }) => sameKeys(output.processing, s.processing),
    },
    namesItQueuedOnce: {
      description: 'The key an add names waits at most once afterwards',
      condition: ({ input: [, key], output }) => output.queued.filter((k) => k === key).length <= 1,
    },
    aNewKeyWaitsAtTheEnd: {
      description: 'A key neither marked nor held, once added, waits at the end of the queue',
      condition: ({ input: [s, key], output }) => (!has(s.dirty, key) && !has(s.processing, key) ? output.queued.at(-1) === key : true),
    },
    aMarkedKeyChangesNothing: {
      description: 'A key already marked as needing a reconcile, added again, changes nothing',
      condition: ({ input: [s, key], output }) =>
        has(s.dirty, key)
          ? sameKeys(output.queued, s.queued) && sameKeys(output.dirty, s.dirty) && sameKeys(output.processing, s.processing)
          : true,
    },
    aHeldKeyIsMarkedNotQueued: {
      description: 'A key a worker holds, added, is marked and not queued',
      condition: ({ input: [s, key], output }) => (has(s.processing, key) ? has(output.dirty, key) && !has(output.queued, key) : true),
    },
  },
});

/** `addKey`'s type, which `src/workqueue/workqueue.ts` takes. */
export type AddKey = Implementation<typeof addKeySpec>;

const takeKeySpec = spec<(state: QueueState) => { readonly state: QueueState; readonly taken: string | null }>({
  requires: ({ input: [s] }) => shaped(s) && (s.queued.length === 0 || !has(s.queued.slice(1), s.queued.at(0) ?? '')),
  ensures: {
    staysShaped: {
      description: 'A take leaves every queued key marked and no key both queued and held',
      condition: ({ output }) => shaped(output.state),
    },
    dropsTheHead: {
      description: 'A take drops the head of the queue and nothing else, and hands it',
      condition: ({ input: [s], output }) =>
        s.queued.length === 0
          ? output.taken === null && sameKeys(output.state.queued, s.queued)
          : output.taken === (s.queued.at(0) ?? '') && sameKeys(output.state.queued, s.queued.slice(1)),
    },
    takeHolds: {
      description: 'The key a take hands is held by the worker',
      condition: ({ output }) => (output.taken === null ? true : has(output.state.processing, output.taken)),
    },
    takeUnqueues: {
      description: 'The key a take hands is no longer queued',
      condition: ({ output }) => (output.taken === null ? true : !has(output.state.queued, output.taken)),
    },
    takeUnmarks: {
      description: 'The key a take hands is no longer marked as needing a reconcile',
      condition: ({ output }) => (output.taken === null ? true : !has(output.state.dirty, output.taken)),
    },
    neverTwoAtOnce: {
      description: 'The key a take hands is not one a worker held before',
      condition: ({ input: [s], output }) => (output.taken === null ? true : !has(s.processing, output.taken)),
    },
    emptyChangesNothing: {
      description: 'A take from an empty queue changes nothing',
      condition: ({ input: [s], output }) =>
        s.queued.length === 0 ? sameKeys(output.state.dirty, s.dirty) && sameKeys(output.state.processing, s.processing) : true,
    },
  },
});

/** `takeKey`'s type, which `src/workqueue/workqueue.ts` takes. */
export type TakeKey = Implementation<typeof takeKeySpec>;

const doneKeySpec = spec<(state: QueueState, key: string) => QueueState>({
  requires: ({ input: [s, key] }) => shaped(s) && s.queued.filter((k) => k === key).length <= 1 && has(s.processing, key),
  ensures: {
    staysShaped: {
      description: 'A done leaves every queued key marked and no key both queued and held',
      condition: ({ output }) => shaped(output),
    },
    queuesOnlyTheKey: {
      description: 'A done leaves the queue as it was, or with its key at the end and not before: a key waits at most once',
      condition: ({ input: [s, key], output }) =>
        sameKeys(output.queued, s.queued) || (sameKeys(output.queued, [...s.queued, key]) && !has(s.queued, key)),
    },
    letsItGo: {
      description: "A done ends the worker's hold on its key",
      condition: ({ input: [, key], output }) => !has(output.processing, key),
    },
    namesItQueuedOnce: {
      description: 'The key a done names waits at most once afterwards',
      condition: ({ input: [, key], output }) => output.queued.filter((k) => k === key).length <= 1,
    },
    aMarkedKeyRunsAgain: {
      description: 'A key added while it was held is queued again once its worker is done',
      condition: ({ input: [s, key], output }) => (has(s.dirty, key) ? output.queued.at(-1) === key : true),
    },
    anUnmarkedKeyIsLetGo: {
      description: 'A key nobody added while it was held is neither queued nor held once its worker is done',
      condition: ({ input: [s, key], output }) => (has(s.dirty, key) ? true : !has(output.queued, key) && !has(output.processing, key)),
    },
  },
});

/** `doneKey`'s type, which `src/workqueue/workqueue.ts` takes. */
export type DoneKey = Implementation<typeof doneKeySpec>;
