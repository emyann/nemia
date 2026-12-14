/**
 * A list of tools read as a set (objects, src/proposal-diff.ts, `listItems` and `setChange`), so a reordered list is no change and a
 * change of five items says what entered and what left.
 *
 * The laws are exported as specs and held by running them on real lists (`test/proposal-diff.test.ts`): the verifier runs out of work on
 * a fold over strings and arrays, so no function takes an `Implementation` of them, and the proof of each is left to that test. Measured
 * on tsverify 0.10.0 (2026-12-13), `setChange` typed by its spec: `enteredAreNew` proved, the other five `bounded` (out of work, 11 to
 * 14 s each, `keptCounted` among them, written with `.findIndex` as the code too); with the code as it is, Z3 ran out of memory.
 */
import { spec } from '@emyann/tsverify';

/** A list read as a set: what entered it, in the new list's order; what left it, in the old list's order; how many items stayed. */
export type SetChange = { readonly entered: readonly string[]; readonly left: readonly string[]; readonly kept: number };

/** Whether no two of `items` are the same. */
const once = (items: readonly string[]) => items.every((one, at) => !items.slice(0, at).includes(one));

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
