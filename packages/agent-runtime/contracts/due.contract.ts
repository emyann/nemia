/**
 * How long until the engine's next move by its own clock (agent-runtime, src/core/due.ts, `dueIn`): what a pass reports as
 * `TickReport.dueInMs`, so the layer above ticks the engine again at that moment rather than on an interval. Every duration `observe`
 * judges (`domain.ts`) is a clock here: a task's deadline, the grace window of a session not yet seen, a respawn's gap, a restart's
 * backoff. Each is read off a task's fold by the shell (`clocksOf`) as how long it has run and how long it may: by `elapsedMs`, as
 * `observe` reads it, so the moment it names is the one `observe` acts at, on whichever clock.
 *
 * A clock that does not count now — a deadline while a sessions' drain stands or its attempt is held at its hook, which `observe` does
 * not fire — names no moment: what makes it count again is written to the journal, and that write wakes the layer above. A clock already
 * run out names none either: the pass that read it acted on it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One duration `observe` judges, as a pass reads it: how long it has run, how long it may, and whether it counts now. */
export type RunningClock = { readonly elapsedMs: number; readonly spanMs: number; readonly counts: boolean };

/** Whether a clock still owes a move: it counts, and has not run out. */
const owes = (c: RunningClock) => c.counts && c.elapsedMs < c.spanMs;

/** Whether a duration is whole milliseconds from 0, so a difference of two is exact. */
const whole = (ms: number) => Number.isSafeInteger(ms) && ms >= 0;

const dueInSpec = spec<(clocks: readonly RunningClock[]) => number | null>({
  /** Every clock is whole milliseconds from 0. */
  requires: ({ input: [clocks] }) => clocks.every((c) => whole(c.elapsedMs) && whole(c.spanMs)),
  ensures: {
    noneOwedNone: {
      description: 'With no clock that counts and has time left, the engine names no moment: a write or the backstop wakes it',
      condition: ({ input: [clocks], output }) => clocks.some((c) => owes(c)) || output === null,
    },
    owedNamed: {
      description: 'A clock that counts and has time left names a moment',
      condition: ({ input: [clocks], output }) => !clocks.some((c) => owes(c)) || output !== null,
    },
    later: {
      description: 'The moment named is after now: a clock run out is the pass’s own to act on, never a moment to wake at',
      condition: ({ output }) => output === null || output > 0,
    },
    noneMissed: {
      description: 'The moment named comes no later than any clock that counts runs out',
      condition: ({ input: [clocks], output }) =>
        output === null || clocks.every((c) => !owes(c) || output <= c.spanMs - c.elapsedMs),
    },
    onAClock: {
      description: 'The moment named is the one a counting clock runs out at: a stopped clock moves nothing, so wakes nothing',
      condition: ({ input: [clocks], output }) => output === null || clocks.some((c) => owes(c) && output === c.spanMs - c.elapsedMs),
    },
  },
});

/** `dueIn`'s type, which `src/core/due.ts` takes. */
export type DueIn = Implementation<typeof dueInSpec>;
