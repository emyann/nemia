/**
 * What a refused workflow file answers with (src/step/step.ts): every problem its reader found, each a cause of the Status, and each
 * placed on the line of the file it is about.
 *
 * `causesAnswered` judges which of the causes a reader gathered are answered. A step file is read key by key and every problem found is
 * gathered, but a key refused once can make a later judgement refuse it again for the same fault (a value left out, then missed), so
 * a key keeps the first cause found on it. A cause about no one key (the step as a whole, a body that is empty) is always kept. Nothing
 * is reordered: the reader finds the lines in the file's order, and a client sorts by line where it shows them so.
 *
 * `causePlaced` puts a cause on the file: where the reader already said its line (a line YAML refuses, a key no step has, a key set
 * twice), that place is kept; otherwise a cause about a key the file writes is placed where that key's value starts. A cause about a
 * key the file does not write (a key its agent gave it), or about no key, has no place: a client shows it above the file.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CauseCode } from 'objects';

/** One problem of a file, as the Status carries it: its code, the key it is about, its words, and where it sits in the file. */
export type PlacedCause = {
  readonly reason: CauseCode;
  readonly field?: string;
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
};

/** Where the value of the key a cause's `field` names starts in the file, counted from 1: the line, and the column on it. */
export type FieldSpot = { readonly field: string; readonly line: number; readonly column: number };

const causesAnsweredSpec = spec<(causes: readonly PlacedCause[]) => PlacedCause[]>({
  ensures: {
    noneMadeUp: {
      description: 'Every cause answered is one the reader found',
      condition: ({ input: [causes], output }) => output.every((c) => causes.includes(c)),
    },
    oneCauseAKey: {
      description: 'No two causes answered are about the same key',
      condition: ({ output }) => output.every((c, i) => c.field === undefined || output.every((d, j) => j === i || d.field !== c.field)),
    },
    everyKeySaid: {
      description: 'Every key a problem was found on is answered with a cause',
      condition: ({ input: [causes], output }) => causes.every((c) => c.field === undefined || output.some((d) => d.field === c.field)),
    },
    firstFoundOnAKey: {
      description: "A key's cause is the first found on it, never one a refusal before it left behind",
      condition: ({ input: [causes], output }) =>
        output.every((c) => c.field === undefined || causes.find((d) => d.field === c.field) === c),
    },
    wholeStepCausesKept: {
      description: 'A cause about no one key is always answered',
      condition: ({ input: [causes], output }) => causes.every((c) => c.field !== undefined || output.includes(c)),
    },
    foundOrder: {
      description: 'Causes are answered in the order the reader found them, each once',
      condition: ({ input: [causes], output }) =>
        output.every((c, i) => {
          const before = output[i - 1];
          return i === 0 || before === undefined || causes.indexOf(before) < causes.indexOf(c);
        }),
    },
  },
});

/** `causesAnswered`'s type, which `src/step/step.ts` takes: the causes a refused file answers with, of those its reader gathered. */
export type CausesAnswered = Implementation<typeof causesAnsweredSpec>;

const causePlacedSpec = spec<(cause: PlacedCause, spots: readonly FieldSpot[]) => PlacedCause>({
  ensures: {
    saysTheSame: {
      description: 'A cause placed keeps its code, its key and its words',
      condition: ({ input: [cause], output }) =>
        output.reason === cause.reason && output.field === cause.field && output.message === cause.message,
    },
    readerPlaceKept: {
      description: 'A cause the reader placed stays where the reader put it',
      condition: ({ input: [cause], output }) =>
        cause.line === undefined || (output.line === cause.line && output.column === cause.column),
    },
    placedOnItsKey: {
      description: 'A cause about a key the file writes is placed where the value of that key starts',
      condition: ({ input: [cause, spots], output }) => {
        const spot = spots.find((s) => s.field === cause.field);
        return cause.line !== undefined || spot === undefined || (output.line === spot.line && output.column === spot.column);
      },
    },
    unplacedOffTheFile: {
      description: 'A cause about no key the file writes has no place in it',
      condition: ({ input: [cause, spots], output }) =>
        cause.line !== undefined ||
        spots.some((s) => s.field === cause.field) ||
        (output.line === undefined && output.column === undefined),
    },
  },
});

/** `causePlaced`'s type, which `src/step/step.ts` takes: a cause put on the line of the file its key sits on. */
export type CausePlaced = Implementation<typeof causePlacedSpec>;
