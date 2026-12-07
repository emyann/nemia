/**
 * What the board decides of a diff before the look's `DiffLines` draws it (apps/web, src/lib/diffRows.ts and src/lib/proposalDiff.ts):
 * the words that changed inside a changed line (`wordMarks`), each removed line paired with the added line that replaced it so both
 * light those words (`markedRows`), a file's unified diff as numbered rows with its mark taken out of its text (`unifiedRows`, the run
 * gate's diff), and a list of tools read as a set (`listItems`, `setChange`), so a reordered list is no change and a change of five
 * items says what entered and what left.
 *
 * A row's text is the line's own: its mark (`+`, `−`) is a column of its own, never written into the text, so a Markdown item that a
 * line removes reads `- item`, not `- - item`. A row is numbered on each side it stands on: a removed line by where it was, an added
 * line by where it is now, a kept line by both.
 *
 * The laws are exported as specs and held by running them on real lines (`test/diff-rows.test.ts`, `test/proposal-diff.test.ts`): the
 * verifier runs out of work on a fold over strings and arrays of rows, so no function takes an `Implementation` of them, and the proof
 * of each is left to those tests. What no law reaches (that the lit words are the fewest, that a long paragraph lights only the phrases
 * that changed, the threshold under which a pair lights nothing) is theirs too.
 */
import { spec } from '@emyann/tsverify';

/**
 * What a line of a diff is, for how it is drawn: a file's header, a hunk's header or a run left out, an added line, a removed one, or
 * one kept.
 */
export type DiffLine = 'meta' | 'hunk' | 'added' | 'removed' | 'context';

/** A run of a line's text, and whether it is lit as a change inside its line. */
export type Segment = { readonly text: string; readonly changed: boolean };

/**
 * One row of a diff as the look draws it: its kind, its number in the text as it was and as it is now (null on a side it does not
 * stand on, and on a header or a run left out), and its text in segments.
 */
export type DiffRow = {
  readonly kind: DiffLine;
  readonly was: number | null;
  readonly now: number | null;
  readonly words: readonly Segment[];
};

/** The two sides of a changed line, each in segments. */
export type WordMarks = { readonly was: readonly Segment[]; readonly now: readonly Segment[] };

/** A list read as a set: what entered it, in the new list's order; what left it, in the old list's order; how many items stayed. */
export type SetChange = { readonly entered: readonly string[]; readonly left: readonly string[]; readonly kept: number };

/** The text `words` spell, segment after segment. */
const spelled = (words: readonly Segment[]) => words.map((word) => word.text).join('');

/** The text `words` spell where they are not lit. */
const unlit = (words: readonly Segment[]) =>
  words
    .filter((word) => !word.changed)
    .map((word) => word.text)
    .join('');

/** Whether any of `words` is lit. */
const lit = (words: readonly Segment[]) => words.some((word) => word.changed);

/** Whether no two of `items` are the same. */
const once = (items: readonly string[]) => items.every((one, at) => !items.slice(0, at).includes(one));

/** Whether a line of a unified diff adds a line: a `+` that opens no file's header. */
const adds = (line: string) => line.startsWith('+') && !line.startsWith('+++ ');

/** Whether a line of a unified diff removes a line: a `-` that opens no file's header. */
const removes = (line: string) => line.startsWith('-') && !line.startsWith('--- ');

export const wordMarksSpec = spec<(was: string, now: string) => WordMarks>({
  ensures: {
    wasSpelledWhole: {
      description: 'The old side spells the old line whole, nothing dropped and nothing added',
      condition: ({ input: [was], output }) => spelled(output.was) === was,
    },
    nowSpelledWhole: {
      description: 'The new side spells the new line whole, nothing dropped and nothing added',
      condition: ({ input: [, now], output }) => spelled(output.now) === now,
    },
    noEmptySegment: {
      description: 'No segment is empty, so nothing lit is invisible',
      condition: ({ output }) => output.was.every((word) => word.text.length > 0) && output.now.every((word) => word.text.length > 0),
    },
    runsJoined: {
      description: 'Two segments side by side differ in whether they are lit: a lit run is one band, not several touching',
      condition: ({ output }) =>
        output.was.every((word, at) => at === 0 || output.was.at(at - 1)?.changed !== word.changed) &&
        output.now.every((word, at) => at === 0 || output.now.at(at - 1)?.changed !== word.changed),
    },
    sameLineLightsNothing: {
      description: 'A line paired with itself lights nothing on either side',
      condition: ({ input: [was, now], output }) => was !== now || (!lit(output.was) && !lit(output.now)),
    },
    unlitIsShared: {
      description: 'Where anything is lit, what is left unlit is the same text on both sides: the words the two lines share',
      condition: ({ output }) => (!lit(output.was) && !lit(output.now)) || unlit(output.was) === unlit(output.now),
    },
    sharingNothingLightsNothing: {
      description: 'Two lines with no character in common light nothing: a pair too unlike to mark is left to its band',
      condition: ({ input: [was, now], output }) => was.split('').some((c) => now.includes(c)) || (!lit(output.was) && !lit(output.now)),
    },
  },
});
/** `wordMarks`'s type, which src/lib/diffRows.ts takes. */
export type WordMarksOf = (was: string, now: string) => WordMarks;

export const markedRowsSpec = spec<(rows: readonly DiffRow[]) => readonly DiffRow[]>({
  requires: ({ input: [rows] }) => rows.every((row) => row.words.every((word) => !word.changed)),
  ensures: {
    rowForRow: {
      description: 'Every row is kept, in its order, of its kind and at its numbers',
      condition: ({ input: [rows], output }) =>
        output.length === rows.length &&
        rows.every((row, at) => {
          const out = output.at(at);
          return out !== undefined && out.kind === row.kind && out.was === row.was && out.now === row.now;
        }),
    },
    textKept: {
      description: 'Every row spells the same text it was given: marking changes how a line is lit, never what it says',
      condition: ({ input: [rows], output }) => rows.every((row, at) => spelled(output.at(at)?.words ?? []) === spelled(row.words)),
    },
    onlyChangesLit: {
      description: 'Only an added or a removed row lights words: a kept line, a header and a run left out light none',
      condition: ({ output }) => output.every((row) => row.kind === 'added' || row.kind === 'removed' || !lit(row.words)),
    },
    unpairedLightsNothing: {
      description: 'A removed row with no added row after its run, or an added row with no removed row before its run, lights nothing',
      condition: ({ output }) =>
        output.every((row, at) => {
          const next = output.at(at + 1);
          const before = output.at(at - 1);
          const alone =
            (row.kind === 'removed' && (next === undefined || next.kind !== 'removed') && (next === undefined || next.kind !== 'added')) ||
            (row.kind === 'added' && (at === 0 || before === undefined || (before.kind !== 'added' && before.kind !== 'removed')));
          return !alone || !lit(row.words);
        }),
    },
  },
});
/** `markedRows`'s type, which src/lib/diffRows.ts takes. */
export type MarkedRowsOf = (rows: readonly DiffRow[]) => readonly DiffRow[];

export const unifiedRowsSpec = spec<(lines: readonly string[]) => readonly DiffRow[]>({
  ensures: {
    rowPerLine: {
      description: 'Each line of the diff is one row, in its order',
      condition: ({ input: [lines], output }) => output.length === lines.length,
    },
    addedIsAdded: {
      description: 'A line that opens with + (and opens no file header) is an added row, its text the line without its mark',
      condition: ({ input: [lines], output }) =>
        lines.every(
          (line, at) => !adds(line) || (output.at(at)?.kind === 'added' && spelled(output.at(at)?.words ?? []) === line.slice(1)),
        ),
    },
    removedIsRemoved: {
      description: 'A line that opens with - (and opens no file header) is a removed row, its text the line without its mark',
      condition: ({ input: [lines], output }) =>
        lines.every(
          (line, at) => !removes(line) || (output.at(at)?.kind === 'removed' && spelled(output.at(at)?.words ?? []) === line.slice(1)),
        ),
    },
    hunkIsHunk: {
      description: "A hunk's header (@@) is a hunk row, its text the header whole, numbered on neither side",
      condition: ({ input: [lines], output }) =>
        lines.every((line, at) => {
          const row = output.at(at);
          return !line.startsWith('@@') || (row?.kind === 'hunk' && row.was === null && row.now === null && spelled(row.words) === line);
        }),
    },
    sidesNumbered: {
      description: 'An added row has no old number and a removed row no new one; a header or a run left out has neither',
      condition: ({ output }) =>
        output.every(
          (row) =>
            (row.kind !== 'added' || row.was === null) &&
            (row.kind !== 'removed' || row.now === null) &&
            ((row.kind !== 'meta' && row.kind !== 'hunk') || (row.was === null && row.now === null)),
        ),
    },
    keptCountsOn: {
      description: 'A kept row after a kept row stands one line further on each side',
      condition: ({ output }) =>
        output.every((row, at) => {
          const before = output.at(at - 1);
          if (at === 0 || before === undefined || row.kind !== 'context' || before.kind !== 'context') return true;
          return (
            row.was !== null &&
            row.now !== null &&
            before.was !== null &&
            before.now !== null &&
            row.was === before.was + 1 &&
            row.now === before.now + 1
          );
        }),
    },
    nothingLit: {
      description: 'A parsed row lights no word: pairing is markedRows’',
      condition: ({ output }) => output.every((row) => !lit(row.words)),
    },
  },
});
/** `unifiedRows`'s type, which src/lib/diffRows.ts takes. */
export type UnifiedRowsOf = (lines: readonly string[]) => readonly DiffRow[];

export const listItemsSpec = spec<(text: string) => readonly string[]>({
  ensures: {
    noBlankItem: {
      description: 'No item is blank, so a trailing comma or a doubled one adds no tool',
      condition: ({ output }) => output.every((item) => item.trim().length > 0),
    },
    itemsTrimmed: {
      description: 'Each item is written without the spaces around its commas',
      condition: ({ output }) => output.every((item) => item === item.trim()),
    },
    commaOnlyInBrackets: {
      description: 'An item holds a comma only inside its brackets: Bash(git log --format=%H,%s) stays one tool',
      condition: ({ output }) =>
        output.every((item) => !item.includes(',') || (item.includes('(') && item.indexOf('(') < item.indexOf(','))),
    },
    oneToolIsOne: {
      description: 'A text with no comma is one item, itself trimmed, or none where it is blank',
      condition: ({ input: [text], output }) =>
        text.includes(',') || (text.trim() === '' ? output.length === 0 : output.length === 1 && output.at(0) === text.trim()),
    },
  },
});
/** `listItems`'s type, which src/lib/proposalDiff.ts takes. */
export type ListItemsOf = (text: string) => readonly string[];

export const setChangeSpec = spec<(was: readonly string[], now: readonly string[]) => SetChange>({
  ensures: {
    enteredAreNew: {
      description: 'Every item said to enter is in the new list and was not in the old',
      condition: ({ input: [was, now], output }) => output.entered.every((item) => now.includes(item) && !was.includes(item)),
    },
    everyNewEnters: {
      description: 'Every item of the new list that was not in the old is said to enter',
      condition: ({ input: [was, now], output }) => now.every((item) => was.includes(item) || output.entered.includes(item)),
    },
    leftAreGone: {
      description: 'Every item said to leave was in the old list and is not in the new',
      condition: ({ input: [was, now], output }) => output.left.every((item) => was.includes(item) && !now.includes(item)),
    },
    everyGoneLeaves: {
      description: 'Every item of the old list that is not in the new is said to leave',
      condition: ({ input: [was, now], output }) => was.every((item) => now.includes(item) || output.left.includes(item)),
    },
    saidOnce: {
      description: 'No item is said to enter, or to leave, twice',
      condition: ({ output }) => once(output.entered) && once(output.left),
    },
    keptCounted: {
      description: 'What stayed is counted once each: the items of the new list, told apart, that were in the old',
      condition: ({ input: [was, now], output }) =>
        output.kept === now.filter((item, at) => was.includes(item) && !now.slice(0, at).includes(item)).length,
    },
  },
});
/** `setChange`'s type, which src/lib/proposalDiff.ts takes. */
export type SetChangeOf = (was: readonly string[], now: readonly string[]) => SetChange;
