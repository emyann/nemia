/**
 * What a read of a factory's program's log is of (agent-orchestrator, src/program/log.ts, `programLogAsked`), from what it was asked and
 * the program's latest attempt (`latest`, attempts counted from 1, 0 where its process was never started): which attempt is read and how
 * many lines at most, or the refusal the door answers. A read names at most one place: an attempt, whose last lines are read
 * (`attempt`), or a position an earlier page gave, to read on from it (`from`) or back before it (`before`), each a position in one
 * attempt's output; it names none for the latest attempt's last lines. How a position is spelled, and whether it is of the task the
 * program runs as now, are the door's: a test holds them.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { PageBounds } from 'objects';

/** What a read asked, each null where it was not: `from` and `before` as the attempt their position is in. */
export type ProgramLogAsk = {
  readonly attempt: number | null;
  readonly from: number | null;
  readonly before: number | null;
  readonly limit: number | null;
};

/** The attempt read, null where the program has none yet, and the most lines; or what the read is refused for. */
export type ProgramLogRead =
  | { readonly attempt: number | null; readonly lines: number }
  | { readonly refused: 'places' | 'limit' | 'attempt' };

/** Whether a read names more than one place to read. */
const placesNamed = (ask: ProgramLogAsk) =>
  (ask.attempt !== null && ask.from !== null) ||
  (ask.attempt !== null && ask.before !== null) ||
  (ask.from !== null && ask.before !== null);

/** Whether a `limit` is one a read takes: none, or a whole number from 1. */
const limitTaken = (limit: number | null) => limit === null || (Number.isInteger(limit) && limit >= 1);

/** The attempt a read of one place names, null where it names none. */
const named = (ask: ProgramLogAsk) => ask.attempt ?? ask.from ?? ask.before;

/** Whether the attempt a read names, where it names one, is one the program has. */
const attemptHad = (ask: ProgramLogAsk, latest: number) => {
  const n = named(ask);
  return n === null || (Number.isInteger(n) && n >= 1 && n <= latest);
};

const programLogAskedSpec = spec<(ask: ProgramLogAsk, latest: number, bounds: PageBounds) => ProgramLogRead>({
  requires: ({ input: [, latest, bounds] }) =>
    Number.isSafeInteger(latest) &&
    latest >= 0 &&
    Number.isSafeInteger(bounds.byDefault) &&
    Number.isSafeInteger(bounds.most) &&
    bounds.byDefault >= 1 &&
    bounds.byDefault <= bounds.most,
  ensures: {
    refusedForItsPlacesExactlyWhenItNamesTwo: {
      description: 'A read is refused for its places exactly when it names more than one of an attempt, a from and a before',
      condition: ({ input: [ask], output }) => ('refused' in output && output.refused === 'places') === placesNamed(ask),
    },
    refusedForItsLimitExactlyWhenItIsNoCount: {
      description: 'A read of one place is refused for its limit exactly when that is no whole number from 1',
      condition: ({ input: [ask], output }) =>
        placesNamed(ask) || ('refused' in output && output.refused === 'limit') === !limitTaken(ask.limit),
    },
    refusedForItsAttemptExactlyWhenTheProgramHasNone: {
      description: 'A read asked right is refused for its attempt exactly when it names one the program does not have',
      condition: ({ input: [ask, latest], output }) =>
        placesNamed(ask) || !limitTaken(ask.limit) || ('refused' in output && output.refused === 'attempt') === !attemptHad(ask, latest),
    },
    theAttemptNamedIsRead: {
      description: 'A read that names an attempt, by itself or by a position in it, is of that attempt, whatever started since',
      condition: ({ input: [ask], output }) => 'refused' in output || named(ask) === null || output.attempt === named(ask),
    },
    theLatestWhenNoneIsNamed: {
      description: 'A read that names no place is of the latest attempt, or of none where the program was never started',
      condition: ({ input: [ask, latest], output }) =>
        'refused' in output || named(ask) !== null || output.attempt === (latest === 0 ? null : latest),
    },
    asManyLinesAsAskedUpToTheMost: {
      description: 'A read is of as many lines as it asks, the default where it asks no count, and never more than the most',
      condition: ({ input: [ask, , bounds], output }) =>
        'refused' in output || output.lines === Math.min(ask.limit ?? bounds.byDefault, bounds.most),
    },
  },
});

/** `programLogAsked`'s type, which `src/program/log.ts` takes. */
export type ProgramLogAskedOf = Implementation<typeof programLogAskedSpec>;
