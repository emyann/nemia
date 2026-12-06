/**
 * How long the run controller's work queue waits before it adds again a run whose reconcile failed (agent-orchestrator,
 * src/workqueue/workqueue.ts, `retryDelay`): client-go's item exponential failure rate limiter, "a simple baseDelay*2^<num-failures>
 * limit", capped. The first failure waits the base, each failure after it twice the one before, and none longer than the cap; a reconcile
 * that succeeds forgets the run's failures, as client-go's `Forget` does.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const capped = (ms: number, maxMs: number) => (ms < maxMs ? ms : maxMs);

const retryDelaySpec = spec<(failures: number, baseMs: number, maxMs: number) => number>({
  requires: ({ input: [failures, baseMs, maxMs] }) =>
    Number.isInteger(failures) &&
    failures >= 0 &&
    failures <= 64 &&
    Number.isInteger(baseMs) &&
    Number.isInteger(maxMs) &&
    baseMs > 0 &&
    baseMs <= maxMs &&
    maxMs <= 1_000_000_000,
  ensures: {
    firstWaitsTheBase: {
      description: 'A run that has failed no time before waits the base',
      condition: ({ input: [failures, baseMs], output }) => (failures === 0 ? output === baseMs : true),
    },
    secondWaitsTwice: {
      description: 'A run that has failed once before waits twice the base, or the cap where that is shorter',
      condition: ({ input: [failures, baseMs, maxMs], output }) => (failures === 1 ? output === capped(2 * baseMs, maxMs) : true),
    },
    thirdWaitsFourTimes: {
      description: 'A run that has failed twice before waits four times the base, or the cap where that is shorter',
      condition: ({ input: [failures, baseMs, maxMs], output }) => (failures === 2 ? output === capped(4 * baseMs, maxMs) : true),
    },
    neverPastTheCap: {
      description: 'No wait is longer than the cap',
      condition: ({ input: [, , maxMs], output }) => output <= maxMs,
    },
    neverUnderTheBase: {
      description: 'No wait is shorter than the base',
      condition: ({ input: [, baseMs], output }) => output >= baseMs,
    },
  },
});

/** `retryDelay`'s type, which `src/workqueue/workqueue.ts` takes. */
export type RetryDelay = Implementation<typeof retryDelaySpec>;
