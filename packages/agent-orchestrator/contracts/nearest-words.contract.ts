/**
 * Which of the words a place in a step file takes are near the word a person typed there (src/near/near.ts, `nearestWords`): what a
 * refusal suggests. One near word is written in place of the typed one (`fix`), several are asked about (`hint`), none says nothing:
 * `causePlaced` (`file-causes.contract.ts`) decides that.
 *
 * Each word comes measured against the typed one (`measured`, src/near/near.ts), twice: `stems`, the letters to change between the two
 * words once case, dashes and a plural ending are set aside, which says whether they are near (`retry` and `retries` are the same stem);
 * and `letters`, the letters to change between them as written, which says which of two equally near stems is nearer (`cheks` is nearer
 * `checks` than `check`). A short word is near only where little of it changes: two letters of a word of four would make it any other.
 *
 * The measure is a loop over two strings, held by a table of real words in `src/near/near.test.ts`; the choice is proved here. That some
 * word is answered wherever one is near asks an induction over the list, which the solver does not make: the same test holds it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A word a place takes, measured against the word typed there: the letters to change between their stems, and between them as written. */
export type MeasuredWord = { readonly word: string; readonly stems: number; readonly letters: number };

/** How many letters of its stem may change for a typed word of `length` letters to be taken for another. */
const reach = (length: number) => {
  if (length < 3) return 0;
  return length < 6 ? 1 : 2;
};

/** Whether `m` is near a typed word of `length` letters. */
const near = (length: number, m: MeasuredWord) => m.stems <= reach(length);

/** Whether `a` is nearer the typed word than `b`: by their stems, then as written. */
const nearer = (a: MeasuredWord, b: MeasuredWord) => a.stems < b.stems || (a.stems === b.stems && a.letters < b.letters);

const nearestWordsSpec = spec<(length: number, words: readonly MeasuredWord[]) => MeasuredWord[]>({
  requires: ({ input: [length, words] }) =>
    Number.isInteger(length) &&
    length >= 1 &&
    words.every((w) => Number.isInteger(w.stems) && w.stems >= 0 && Number.isInteger(w.letters) && w.letters >= 0),
  ensures: {
    onlyWordsTaken: {
      description: 'Every word suggested is one the place takes',
      condition: ({ input: [, words], output }) =>
        output.every((o) => words.some((w) => w.word === o.word && w.stems === o.stems && w.letters === o.letters)),
    },
    onlyNearWords: {
      description:
        'No word is suggested that is far from the one typed: a word of up to 2 letters keeps its stem, up to 5 changes 1, longer 2',
      condition: ({ input: [length], output }) => output.every((o) => near(length, o)),
    },
    noneNearer: {
      description: 'No word the place takes is nearer than one suggested',
      condition: ({ input: [, words], output }) => output.every((o) => words.every((w) => !nearer(w, o))),
    },
    everyEquallyNear: {
      description: 'A near word is suggested unless another the place takes is nearer, so two equally near are both said',
      condition: ({ input: [length, words], output }) =>
        words.every((w) => !near(length, w) || words.some((v) => nearer(v, w)) || output.some((o) => o.word === w.word)),
    },
  },
});

/** `nearestWords`' type, which `src/near/near.ts` takes: the words nearest the one typed, in the order the place lists them. */
export type NearestWords = Implementation<typeof nearestWordsSpec>;
