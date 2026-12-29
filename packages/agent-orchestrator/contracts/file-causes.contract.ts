/**
 * What a refused workflow file answers with (src/step/step.ts): every problem its reader found, each a cause of the Status, and each
 * placed on the line of the file it is about.
 *
 * `causesAnswered` judges which of the causes a reader gathered are answered. A step file is read key by key and every problem found is
 * gathered, but a key refused once can make a later judgement refuse it again for the same fault (a value left out, then missed), so
 * a key keeps the first cause found on it: two faults mended on one line are said one load after the other. A cause about no one key (the
 * step or the workflow as a whole, a frontmatter that does not read) is always kept; an empty body is about `body`. Nothing
 * is reordered: the reader finds the lines in the file's order, and a client sorts by line where it shows them so.
 *
 * `causePlaced` puts a cause on the file: on the word it is about, where the reader said one and the file writes it plainly; else where
 * the reader already said its line (a line YAML refuses, a key no step has, a key set twice); else where the value of its key starts. A
 * cause about a key the file does not write (a key its agent gave it), or about no key, has no place: a client shows it above the file.
 *
 * It decides the suggestion too. A reader says the word a cause is about and the words near it (`nearest-words.contract.ts`); a `fix`, the
 * text to write in place of that word, is answered only where exactly one word is near and the file writes the wrong one plainly at the
 * place answered, so a client that replaces the word there writes what the reader meant. Anything less sure (two words equally near, a
 * word in quotes, one a setting or the agent gave), and a word its reader only asks about (a model's id), is a `hint`, a question in words. The hint's words are `src/step/step.ts`'s and no law.
 *
 * The solver proves every law of both. That the rest of `causesAnswered`'s answer keeps the order the reader found is not a law:
 * tsverify does not model `indexOf`, so `test/file-causes.test.ts` holds it by an example.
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
  readonly fix?: string;
  readonly hint?: string;
};

/**
 * The word of a file a cause is about, whether it is a key or in a key's value, and the words near it that would be taken there. With
 * `asks`, a near word is only ever asked about: a model's id, where one digit makes another model, which changes what a run costs and who
 * does the work, so a person types it.
 */
export type WordAbout = { readonly of: 'key' | 'value'; readonly word: string; readonly near: readonly string[]; readonly asks?: true };

/** A problem as a reader finds it, before it is put on the file: with the word it is about, where it is about one. */
export type FoundCause = {
  readonly reason: CauseCode;
  readonly field?: string;
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
  readonly about?: WordAbout;
};

/**
 * A word the file writes plainly, with no quotes: the `field` of the key it is under, whether it is that key or in its value, and where
 * it starts, counted from 1.
 */
export type WordSpot = {
  readonly field: string;
  readonly of: 'key' | 'value';
  readonly word: string;
  readonly line: number;
  readonly column: number;
};

/** Where the value of the key a cause's `field` names starts in the file, counted from 1: the line, and the column on it. */
export type FieldSpot = { readonly field: string; readonly line: number; readonly column: number };

/** Whether two causes are the same problem, said the same: one by its code, key and words. */
const same = (a: PlacedCause, b: PlacedCause) => a.reason === b.reason && a.field === b.field && a.message === b.message;

const causesAnsweredSpec = spec<(causes: readonly PlacedCause[]) => PlacedCause[]>({
  ensures: {
    noneMadeUp: {
      description: 'Every cause answered is one the reader found',
      condition: ({ input: [causes], output }) => output.every((c) => causes.some((d) => same(d, c))),
    },
    oneCauseAKey: {
      description: 'No two causes answered are about the same key',
      condition: ({ output }) => output.every((c, i) => c.field === undefined || output.every((d, j) => j === i || d.field !== c.field)),
    },
    everyKeySaid: {
      description: 'Every key a problem was found on is answered with a cause',
      condition: ({ input: [causes], output }) =>
        causes.every(
          (c, i) => c.field === undefined || causes.slice(0, i).some((b) => b.field === c.field) || output.some((d) => same(d, c)),
        ),
    },
    firstFoundOnAKey: {
      description: "A key's cause is the first found on it, never one a refusal before it left behind",
      condition: ({ input: [causes], output }) =>
        output.every(
          (c) => c.field === undefined || causes.some((d, i) => same(d, c) && causes.slice(0, i).every((e) => e.field !== c.field)),
        ),
    },
    wholeStepCausesKept: {
      description: 'A cause about no one key is always answered',
      condition: ({ input: [causes], output }) => causes.every((c) => c.field !== undefined || output.some((d) => same(d, c))),
    },
    firstFoundFirst: {
      description: 'The first cause the reader found is answered first',
      condition: ({ input: [causes], output }) => {
        const first = causes.at(0);
        const answered = output.at(0);
        return first === undefined || (answered !== undefined && same(answered, first));
      },
    },
  },
});

/** `causesAnswered`'s type, which `src/step/step.ts` takes: the causes a refused file answers with, of those its reader gathered. */
export type CausesAnswered = Implementation<typeof causesAnsweredSpec>;

/** Where the file first writes the word `cause` is about, under the cause's key, or undefined where it writes it nowhere plainly. */
const wordAt = (cause: FoundCause, words: readonly WordSpot[]) =>
  words.find((w) => cause.about !== undefined && w.field === cause.field && w.of === cause.about.of && w.word === cause.about.word);

/** The words near the one `cause` is about: none where it is about none. */
const nearOf = (cause: FoundCause): readonly string[] => (cause.about === undefined ? [] : cause.about.near);

/** Whether `n` counts a line or a column: a whole number from 1. */
const counted = (n: number) => Number.isInteger(n) && n >= 1;

const causePlacedSpec = spec<(cause: FoundCause, spots: readonly FieldSpot[], words: readonly WordSpot[]) => PlacedCause>({
  requires: ({ input: [cause, spots, words] }) =>
    (cause.line === undefined || counted(cause.line)) &&
    (cause.column === undefined || counted(cause.column)) &&
    spots.every((s) => counted(s.line) && counted(s.column)) &&
    words.every((w) => counted(w.line) && counted(w.column)),
  ensures: {
    saysTheSame: {
      description: 'A cause placed keeps its code, its key and its words',
      condition: ({ input: [cause], output }) =>
        output.reason === cause.reason && output.field === cause.field && output.message === cause.message,
    },
    placedOnItsWord: {
      description: 'A cause about a word the file writes plainly is placed where that word starts',
      condition: ({ input: [cause, , words], output }) => {
        const word = wordAt(cause, words);
        return word === undefined || (output.line === word.line && output.column === word.column);
      },
    },
    readerPlaceKept: {
      description: 'A cause the reader placed, about no word the file writes plainly, stays where the reader put it',
      condition: ({ input: [cause, , words], output }) =>
        cause.line === undefined || wordAt(cause, words) !== undefined || (output.line === cause.line && output.column === cause.column),
    },
    placedOnItsKey: {
      description: 'Any other cause about a key the file writes is placed where the value of that key starts',
      condition: ({ input: [cause, spots, words], output }) => {
        const spot = spots.find((s) => s.field === cause.field);
        return (
          cause.line !== undefined ||
          wordAt(cause, words) !== undefined ||
          spot === undefined ||
          (output.line === spot.line && output.column === spot.column)
        );
      },
    },
    unplacedOffTheFile: {
      description: 'A cause about no key and no word the file writes has no place in it',
      condition: ({ input: [cause, spots, words], output }) =>
        cause.line !== undefined ||
        wordAt(cause, words) !== undefined ||
        spots.some((s) => s.field === cause.field) ||
        (output.line === undefined && output.column === undefined),
    },
    fixIsTheOneNearWord: {
      description:
        'A fix is the one word near, answered exactly where the file writes the wrong word plainly and its reader does not only ask',
      condition: ({ input: [cause, , words], output }) => {
        const near = nearOf(cause);
        const sure = near.length === 1 && wordAt(cause, words) !== undefined && cause.about?.asks !== true;
        return output.fix === (sure ? near.at(0) : undefined);
      },
    },
    hintWhereNoFix: {
      description: 'A hint is given exactly where a word is near and no fix can be written, so a cause never carries both',
      condition: ({ input: [cause], output }) => (output.hint !== undefined) === (nearOf(cause).length > 0 && output.fix === undefined),
    },
  },
});

/** `causePlaced`'s type, which `src/step/step.ts` takes: a cause put on the word or the key of the file it is about, with its suggestion. */
export type CausePlaced = Implementation<typeof causePlacedSpec>;
