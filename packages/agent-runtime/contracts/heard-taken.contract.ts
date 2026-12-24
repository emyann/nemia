/**
 * Whether the plan's utilization a session said it heard takes the place of the one the store keeps (agent-runtime,
 * src/harness/claude/heard.ts, `heardTaken`). Every session's reading comes to one file, which the host alone writes: a job says what it
 * heard, and when, on a file of its own run's, which its session can write. So the moment said is the session's word and not the host's: a
 * reading said to come from a moment that has not been is never taken, or it would stand in front of every true one until that moment
 * came. The laws speak of three moments, in milliseconds since the epoch: the kept reading's (null where none is kept), the one said, and
 * now, as the host's clock has it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether `at` is a moment: a number, and not `NaN`. */
const moment = (at: number) => at === at;

/** Whether the moment `at` has been by `now`. */
const hasBeen = (at: number, now: number) => at <= now;

const heardTakenSpec = spec<(keptAt: number | null, saidAt: number, now: number) => boolean>({
  /** Each is a moment: a reading whose time does not parse is no reading, and never reaches this. */
  requires: ({ input: [keptAt, saidAt, now] }) => (keptAt === null || moment(keptAt)) && moment(saidAt) && moment(now),
  ensures: {
    neverFromAheadOfNow: {
      description: 'A reading said to be from a moment that has not been is not taken',
      condition: ({ input: [, saidAt, now], output }) => hasBeen(saidAt, now) || !output,
    },
    firstIsTaken: {
      description: 'Where none is kept, a reading from a moment that has been is taken',
      condition: ({ input: [keptAt, saidAt, now], output }) => keptAt !== null || !hasBeen(saidAt, now) || output,
    },
    newerIsTaken: {
      description: 'A reading newer than the kept one is taken, since the newest is the one the plan is at',
      condition: ({ input: [keptAt, saidAt, now], output }) =>
        keptAt === null || !hasBeen(saidAt, now) || !(saidAt > keptAt) || output,
    },
    keptStandsAgainstNoNewer: {
      description: 'A reading no newer than a kept one from a moment that has been leaves it, so the same reading is never written twice',
      condition: ({ input: [keptAt, saidAt, now], output }) =>
        keptAt === null || !hasBeen(keptAt, now) || saidAt > keptAt || !output,
    },
    keptFromAheadGivesWay: {
      description: 'A kept reading from a moment that has not been gives way to any from one that has, so none stands in front of the true ones',
      condition: ({ input: [keptAt, saidAt, now], output }) =>
        keptAt === null || hasBeen(keptAt, now) || !hasBeen(saidAt, now) || output,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type HeardTaken = Implementation<typeof heardTakenSpec>;
