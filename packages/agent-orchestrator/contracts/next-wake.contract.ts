/**
 * When the run controller wakes a key by the clock alone (agent-orchestrator, src/workqueue/workqueue.ts, `nextWake`): the delay of the
 * one timer a key holds (`armAt` in `workqueue.store.ts`), from the instants a step found at which the key's judgement changes with
 * nothing written — a condition's overdue time, an assignee's return, a pause's timeout, the runtime's next move by its own clock.
 *
 * Each instant arrives as a delay (`delaysOf`): whether it counts — only an instant after the judgement that read it does, since the
 * step judged then and acted on every instant up to it, so an earlier one would wake the key to decide the same nothing, and wake it again,
 * for as long as it stands — and how long from now it is, nothing where it has passed, so that one which fell between the judgement and
 * the arming wakes the key at once. It decides when a key is woken, never what its reconcile does: a key woken early or twice reads the
 * store afresh and decides on that alone, as a Kubernetes controller's requeue after a delay does.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * More time than a date's range holds: what the least-delay helper names
 * where it is given none (`NEVER` in `src/workqueue/workqueue.ts`). */
const NEVER = 9_007_199_254_740_991;

/** One instant a key may be woken at: whether it counts, and how many milliseconds away it is. */
export type Delay = { readonly counts: boolean; readonly delayMs: number };

/** Whether every delay is a whole number of milliseconds from 0, short of `NEVER`. */
const whole = (delays: readonly Delay[]) => delays.every((d) => Number.isSafeInteger(d.delayMs) && d.delayMs >= 0 && d.delayMs < NEVER);

const leastDelaySpec = spec<(delays: readonly Delay[]) => number>({
  /** Every delay is a whole number of milliseconds from 0, short of `NEVER`. */
  requires: ({ input: [delays] }) => whole(delays),
  ensures: {
    noneNever: {
      description: 'With no delay that counts, the answer is `NEVER`',
      condition: ({ input: [delays], output }) => delays.some((d) => d.counts) || output === NEVER,
    },
    someNamed: {
      description: 'With a delay that counts, the answer is short of `NEVER`',
      condition: ({ input: [delays], output }) => !delays.some((d) => d.counts) || output < NEVER,
    },
    noneShorter: {
      description: 'No delay that counts is shorter than the answer',
      condition: ({ input: [delays], output }) => delays.every((d) => !d.counts || output <= d.delayMs),
    },
    oneOfThem: {
      description: 'The answer is the delay of one that counts, or `NEVER`',
      condition: ({ input: [delays], output }) => output === NEVER || delays.some((d) => d.counts && d.delayMs === output),
    },
  },
});

/** `leastDelay`'s type, which `src/workqueue/workqueue.ts` takes: the loop `nextWake` is read through. */
export type LeastDelay = Implementation<typeof leastDelaySpec>;

const nextWakeSpec = spec<(delays: readonly Delay[]) => number | null>({
  /** Every delay is a whole number of milliseconds from 0, short of `NEVER`. */
  requires: ({ input: [delays] }) => whole(delays),
  ensures: {
    noneOwedNoTimer: {
      description: 'With no instant that counts, the key holds no timer: a write or the backstop wakes it',
      condition: ({ input: [delays], output }) => delays.some((d) => d.counts) || output === null,
    },
    owedArms: {
      description: 'An instant that counts arms the key’s timer',
      condition: ({ input: [delays], output }) => !delays.some((d) => d.counts) || output !== null,
    },
    neverNegative: {
      description: 'A timer waits zero milliseconds or more',
      condition: ({ output }) => output === null || output >= 0,
    },
    notPastTheEarliest: {
      description: 'The key wakes no later than the nearest instant that counts',
      condition: ({ input: [delays], output }) => output === null || delays.every((d) => !d.counts || output <= d.delayMs),
    },
    onAnInstant: {
      description: 'The key wakes at an instant that counts: never before every one of them',
      condition: ({ input: [delays], output }) => output === null || delays.some((d) => d.counts && d.delayMs === output),
    },
  },
});

/** `nextWake`'s type, which `src/workqueue/workqueue.ts` takes. */
export type NextWake = Implementation<typeof nextWakeSpec>;
