/** The time as a program reads it, given whole so that a test may move it. */
import { setTimeout as after } from 'node:timers/promises';

/** What the package reads of time. */
export type Clock = {
  /** The time now, in whole milliseconds, which a change of the machine's clock never moves. */
  readonly now: () => number;
  /** Waits so many milliseconds; it ends at once, without an error, where the signal is aborted. */
  readonly sleep: (ms: number, signal: AbortSignal) => Promise<void>;
};

/** The longest wait a timer of Node takes. */
const LONGEST = 2_147_483_647;

/** The machine's time. */
export const CLOCK: Clock = {
  now: () => Math.round(performance.now()),
  sleep: (ms, signal) =>
    after(Math.min(ms, LONGEST), undefined, { signal }).catch((err: unknown) => {
      if (!signal.aborted) throw err;
    }),
};
