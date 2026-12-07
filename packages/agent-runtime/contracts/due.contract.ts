/**
 * How long until the engine's next move by its own clock (agent-runtime, src/core/due.ts, `dueIn`): what a pass reports as
 * `TickReport.dueInMs`, so the layer above ticks the engine again at that moment rather than on an interval. Every duration `observe`
 * judges (`domain.ts`) is a clock here: a task's deadline, the grace window of a session not yet seen, a respawn's gap, a restart's
 * backoff. Each is read off a task's fold by the shell (`clocksOf`) as how much time it has left, from how long it has run (`elapsedMs`, as
 * `observe` reads it) and how long it may, so the moment it names is the one `observe` acts at, on whichever clock.
 *
 * A clock that does not count now — a deadline while a sessions' drain stands or its attempt is held at its hook, which `observe` does
 * not fire — names no moment: what makes it count again is written to the journal, and that write wakes the layer above. A clock already
 * run out names none either: the pass that read it acted on it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The time the least-left helper names where no clock owes a move: more than any clock can have left, `NEVER` in `src/core/due.ts`. */
const NEVER = 4_503_599_627_370_496;

/**
 * One duration `observe` judges, as a pass reads it: how many whole milliseconds it has left (none or fewer once run out), and whether
 * it counts now.
 */
export type RunningClock = { readonly leftMs: number; readonly counts: boolean };

/** Whether a clock still owes a move: it counts, and has time left. */
const owes = (c: RunningClock) => c.counts && c.leftMs > 0;

/** Whether a time left is a whole number of milliseconds short of `NEVER`, so the answer is one of them or `NEVER`. */
const whole = (ms: number) => Number.isSafeInteger(ms) && ms < NEVER;

const leastLeftSpec = spec<(clocks: readonly RunningClock[]) => number>({
  /** Every clock has a whole number of milliseconds left, short of `NEVER`. */
  requires: ({ input: [clocks] }) => clocks.every((c) => whole(c.leftMs)),
  ensures: {
    noneOwedNever: {
      description: 'With no clock that counts and has time left, the answer is `NEVER`',
      condition: ({ input: [clocks], output }) => clocks.some((c) => owes(c)) || output === NEVER,
    },
    owedNamed: {
      description: 'A clock that counts and has time left gives an answer short of `NEVER`',
      condition: ({ input: [clocks], output }) => !clocks.some((c) => owes(c)) || output < NEVER,
    },
    later: {
      description: 'The answer is more than nothing',
      condition: ({ output }) => output > 0,
    },
    noneMissed: {
      description: 'The answer comes no later than any clock that counts runs out',
      condition: ({ input: [clocks], output }) => clocks.every((c) => !owes(c) || output <= c.leftMs),
    },
    onAClock: {
      description: 'The answer is the one a counting clock runs out at, or `NEVER`',
      condition: ({ input: [clocks], output }) => output === NEVER || clocks.some((c) => owes(c) && output === c.leftMs),
    },
  },
});

/** `leastLeft`'s type, which `src/core/due.ts` takes: the loop `dueIn` is read through. */
export type LeastLeft = Implementation<typeof leastLeftSpec>;

const dueInSpec = spec<(clocks: readonly RunningClock[]) => number | null>({
  /** Every clock has a whole number of milliseconds left, short of `NEVER`. */
  requires: ({ input: [clocks] }) => clocks.every((c) => whole(c.leftMs)),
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
      condition: ({ input: [clocks], output }) => output === null || clocks.every((c) => !owes(c) || output <= c.leftMs),
    },
    onAClock: {
      description: 'The moment named is the one a counting clock runs out at: a stopped clock moves nothing, so wakes nothing',
      condition: ({ input: [clocks], output }) => output === null || clocks.some((c) => owes(c) && output === c.leftMs),
    },
  },
});

/** `dueIn`'s type, which `src/core/due.ts` takes. */
export type DueIn = Implementation<typeof dueInSpec>;
