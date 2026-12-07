/**
 * When the run controller wakes a key by the clock alone (agent-orchestrator, src/workqueue/workqueue.ts, `nextWake`): the delay of the
 * one timer a key holds (`armAt` in `workqueue.store.ts`), from the instants a step found at which the key's judgement changes with
 * nothing written — a condition's overdue time, an assignee's return, a pause's timeout, the runtime's next move by its own clock.
 *
 * Only an instant after the judgement that read it arms the timer: the step judged at `judgedAt` and acted on every instant up to it,
 * so an earlier one would wake the key to decide the same nothing, and wake it again, for as long as it stands. An instant that fell
 * between the judgement and the arming (`now`) wakes the key at once. It decides when a key is woken, never what its reconcile does: a
 * key woken early or twice reads the store afresh and decides on that alone, as Kubernetes' `RequeueAfter` does.
 *
 * Times are milliseconds since the epoch: the step's clock when it judged, and the controller's when it arms.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The last moment a date holds, in milliseconds since the epoch. */
const LAST_INSTANT = 8_640_000_000_000_000;

/** Whether `ms` is a whole millisecond of a date's range, so a difference of two is exact. */
const instant = (ms: number) => Number.isSafeInteger(ms) && ms >= 0 && ms <= LAST_INSTANT;

/** Whether an instant falls after the judgement, and so is still owed a wake. */
const owed = (at: number, judgedAt: number) => at > judgedAt;

const nextWakeSpec = spec<(instants: readonly number[], judgedAt: number, now: number) => number | null>({
  /** Every time is a whole millisecond of a date's range, and the controller arms after the step judged. */
  requires: ({ input: [instants, judgedAt, now] }) =>
    instant(judgedAt) && instant(now) && now >= judgedAt && instants.every((at) => instant(at)),
  ensures: {
    noneOwedNoTimer: {
      description: 'With no instant after the judgement, the key holds no timer: a write or the backstop wakes it',
      condition: ({ input: [instants, judgedAt], output }) => instants.some((at) => owed(at, judgedAt)) || output === null,
    },
    owedArms: {
      description: 'An instant after the judgement arms the key’s timer',
      condition: ({ input: [instants, judgedAt], output }) => !instants.some((at) => owed(at, judgedAt)) || output !== null,
    },
    neverNegative: {
      description: 'A timer waits zero milliseconds or more',
      condition: ({ output }) => output === null || output >= 0,
    },
    notPastTheEarliest: {
      description: 'The key wakes no later than the earliest instant after the judgement, or at once where that one has passed',
      condition: ({ input: [instants, judgedAt, now], output }) =>
        output === null || instants.every((at) => !owed(at, judgedAt) || now + output <= at || output === 0),
    },
    notBeforeAnInstant: {
      description: 'The key wakes at an instant after the judgement, or at once where one has passed: never before every one of them',
      condition: ({ input: [instants, judgedAt, now], output }) =>
        output === null || instants.some((at) => owed(at, judgedAt) && (now + output === at || (output === 0 && at <= now))),
    },
  },
});

/** `nextWake`'s type, which `src/workqueue/workqueue.ts` takes. */
export type NextWake = Implementation<typeof nextWakeSpec>;
