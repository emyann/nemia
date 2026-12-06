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
 *
 * What a move keeps of the queue's shape — every queued key marked, none queued and held, a key waiting at most once, the key a take hands
 * held and no longer queued nor marked, no take handing a key already held — is proved of each move on its own
 * (`work-queue-moves.contract.ts`: `addKey`, `takeKey`, `doneKey`, and `without` beneath them): stated over the three moves at once, each
 * of those laws ran the solver out of work, over arrays of keys in the three sets. This step is their dispatch, and its laws are the ones
 * that read which move was made.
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

/** The queue's shape: every queued key marked, and no key both queued and held by a worker. */
const shaped = (s: QueueState) => s.queued.every((k) => has(s.dirty, k)) && s.queued.every((k) => !has(s.processing, k));

/** Whether `key` waits at most once in `xs`. */
const once = (xs: readonly string[], key: string) => xs.filter((k) => k === key).length <= 1;

/** What a move may be given: a queue of that shape, a key waiting at most once (the one the move names, or the next to be taken), and a done only of a key held. */
const given = (s: QueueState, m: QueueMove) =>
  shaped(s) &&
  (m.kind === 'take' ? s.queued.length === 0 || !has(s.queued.slice(1), s.queued.at(0) ?? '') : once(s.queued, m.key)) &&
  (m.kind !== 'done' || has(s.processing, m.key));

const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => b[i] === k);

const unchanged = (a: QueueState, b: QueueState) =>
  sameKeys(a.queued, b.queued) && sameKeys(a.dirty, b.dirty) && sameKeys(a.processing, b.processing);

const last = (xs: readonly string[]) => xs.at(-1);

const workQueueSpec = spec<(state: QueueState, move: QueueMove) => QueueStepped>({
  requires: ({ input: [s, m] }) => given(s, m),
  ensures: {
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
      description: 'A take hands the worker the key that has waited longest',
      condition: ({ input: [s, m], output }) => (m.kind === 'take' && s.queued.length > 0 ? output.taken === (s.queued.at(0) ?? '') : true),
    },
    takeOfNothingWaits: {
      description: 'A take from an empty queue hands nothing and changes nothing',
      condition: ({ input: [s, m], output }) =>
        m.kind === 'take' && s.queued.length === 0 ? output.taken === null && unchanged(s, output.state) : true,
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
export type WorkQueueStep = Implementation<typeof workQueueSpec>;    takeIsFair: {
      description: 'A take hands the worker the key that has waited longest',
      condition: ({ input: [s, m], output }) => (m.kind === 'take' && s.queued.length > 0 ? output.taken === (s.queued.at(0) ?? '') : true),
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
