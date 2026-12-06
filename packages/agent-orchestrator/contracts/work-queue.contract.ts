/**
 * The run controller's work queue, one move at a time (agent-orchestrator, src/workqueue/workqueue.ts, `workQueueStep`): the pure half
 * of the queue of run keys the daemon reconciles, as Kubernetes' client-go workqueue keeps it. Three sets: the keys waiting in order
 * (`queued`), the keys marked as needing a reconcile (`dirty`, every queued key among them), and the keys a worker holds now
 * (`processing`). A move is a key added, the next key taken by a worker, or a key a worker is done with.
 *
 * Its guarantees, client-go's: a key is never queued twice ("stingy"); a key a worker holds is never handed to another until it is done
 * ("a single item will not be processed multiple times concurrently"); a key added while it is held is reconciled again once it is done
 * ("it is allowed for an item to be reenqueued while it is being processed. In this case it will be processed again"); and keys are taken
 * in the order they were added ("fair"). Adding after a delay and backing off are the shell's (`workqueue.store.ts`), which add here when
 * their timer falls; how long a backoff waits is `retry-delay.contract.ts`'s.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The queue's three sets: keys waiting in order, keys marked as needing a reconcile, keys a worker holds. */
export type QueueState = {
  readonly queued: readonly string[];
  readonly dirty: readonly string[];
  readonly processing: readonly string[];
};

/** One move: a key added by a wake, the next key taken by a worker, or a key a worker is done with. */
export type QueueMove =
  | { readonly kind: 'add'; readonly key: string }
  | { readonly kind: 'take' }
  | { readonly kind: 'done'; readonly key: string };

/** The queue after a move, and the key the move handed a worker: only a `take` hands one, and none from an empty queue. */
export type QueueStepped = { readonly state: QueueState; readonly taken: string | null };

const has = (xs: readonly string[], key: string) => xs.includes(key);

const unique = (xs: readonly string[]) => xs.every((x, i) => xs.indexOf(x) === i);

/** The queue's invariant: no key twice in a set, every queued key dirty, and no key both queued and held. */
const wellFormed = (s: QueueState) =>
  unique(s.queued) &&
  unique(s.dirty) &&
  unique(s.processing) &&
  s.queued.every((k) => has(s.dirty, k)) &&
  s.queued.every((k) => !has(s.processing, k));

const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => b[i] === k);

const unchanged = (a: QueueState, b: QueueState) =>
  sameKeys(a.queued, b.queued) && sameKeys(a.dirty, b.dirty) && sameKeys(a.processing, b.processing);

const last = (xs: readonly string[]) => xs.at(-1);

const workQueueSpec = spec<(state: QueueState, move: QueueMove) => QueueStepped>({
  requires: ({ input: [s, m] }) => wellFormed(s) && (m.kind !== 'done' || has(s.processing, m.key)),
  ensures: {
    staysWellFormed: {
      description: 'Every move leaves no key queued twice, every queued key marked, and no key both queued and held by a worker',
      condition: ({ output }) => wellFormed(output.state),
    },
    addQueuesANewKey: {
      description: 'A key neither marked nor held, once added, waits at the end of the queue',
      condition: ({ input: [s, m], output }) =>
        m.kind === 'add' && !has(s.dirty, m.key) && !has(s.processing, m.key) ? last(output.state.queued) === m.key : true,
    },
    addOfAMarkedKeyChangesNothing: {
      description: 'A key already marked as needing a reconcile, added again, changes nothing: it is reconciled once',
      condition: ({ input: [s, m], output }) => (m.kind === 'add' && has(s.dirty, m.key) ? unchanged(s, output.state) : true),
    },
    addWhileHeldWaitsForDone: {
      description: 'A key added while a worker holds it is marked, and not queued, so no second worker takes it at once',
      condition: ({ input: [s, m], output }) =>
        m.kind === 'add' && has(s.processing, m.key)
          ? has(output.state.dirty, m.key) && !has(output.state.queued, m.key)
          : true,
    },
    addHandsNothing: {
      description: 'An add hands no worker a key',
      condition: ({ input: [, m], output }) => (m.kind === 'add' ? output.taken === null : true),
    },
    takeIsFair: {
      description: 'A take hands the worker the key that has waited longest, and holds it: it is no longer queued nor marked',
      condition: ({ input: [s, m], output }) =>
        m.kind === 'take' && s.queued.length > 0
          ? output.taken === s.queued[0] &&
            has(output.state.processing, s.queued[0]) &&
            !has(output.state.queued, s.queued[0]) &&
            !has(output.state.dirty, s.queued[0])
          : true,
    },
    takeOfNothingWaits: {
      description: 'A take from an empty queue hands nothing and changes nothing',
      condition: ({ input: [s, m], output }) =>
        m.kind === 'take' && s.queued.length === 0 ? output.taken === null && unchanged(s, output.state) : true,
    },
    neverTwoAtOnce: {
      description: 'No take hands a key a worker already holds',
      condition: ({ input: [s, m], output }) => (m.kind === 'take' && output.taken !== null ? !has(s.processing, output.taken) : true),
    },
    doneOfAMarkedKeyRunsAgain: {
      description: 'A key added while it was held is queued again once its worker is done, and is held no more',
      condition: ({ input: [s, m], output }) =>
        m.kind === 'done' && has(s.dirty, m.key)
          ? last(output.state.queued) === m.key && !has(output.state.processing, m.key)
          : true,
    },
    doneOfAnUnmarkedKeyLetsItGo: {
      description: 'A key nobody added while it was held is neither queued nor held once its worker is done',
      condition: ({ input: [s, m], output }) =>
        m.kind === 'done' && !has(s.dirty, m.key)
          ? !has(output.state.queued, m.key) && !has(output.state.processing, m.key)
          : true,
    },
    doneHandsNothing: {
      description: 'A done hands no worker a key',
      condition: ({ input: [, m], output }) => (m.kind === 'done' ? output.taken === null : true),
    },
  },
});

/** `workQueueStep`'s type, which `src/workqueue/workqueue.ts` takes. */
export type WorkQueueStep = Implementation<typeof workQueueSpec>;
