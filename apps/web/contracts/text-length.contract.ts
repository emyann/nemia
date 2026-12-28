/**
 * Whether a text the board draws is too long for its place (apps/web, test/text.ts, `lengthVerdict`), the measure the few-words
 * test (`test/few-words.test.ts`) holds every text of the board's `src` to, against its `longText` list of the baseline, which only
 * shrinks (`packages/ui/DESIGN.md`, *How text is written*: a label, a heading and a button are a word or two; any other line, a hover
 * included, is one short sentence).
 *
 * A text is measured before it is judged: its words, each run of non-space characters holding a letter or a digit, a substitution
 * (`${…}`, `{…}`) one word; and its sentences, each ended by `.`, `!` or `?` before a space or its end, a last run with no end one
 * more. The count is held by the test's fixtures, since the verifier does not read a string's split: this contract judges the
 * counts.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where a text stands: `label`, the words of a button, a text link, a tab, a heading primitive or a `label` prop, which name a thing
 * or an act; `line`, every other text a person reads, a hint, an empty state, a hover, an error.
 */
export type TextPlace = 'label' | 'line';

/** A text as the test counted it: where it stands, its words and its sentences. */
export type TextMeasure = { readonly place: TextPlace; readonly words: number; readonly sentences: number };

/** What the test says of a text: it fits its place, or it has too many words, or too many sentences for it. */
export type TextFit = 'fits' | 'tooManyWords' | 'tooManySentences';

const lengthVerdictSpec = spec<(measure: TextMeasure) => TextFit>({
  requires: ({ input: [measure] }) => measure.words >= 0 && measure.sentences >= 0,
  ensures: {
    labelLongPastThreeWords: {
      description:
        "A label is too long exactly when it holds more than three words: a word or two, and room for an article ('Add a skill')",
      condition: ({ input: [measure], output }) => measure.place !== 'label' || (output !== 'fits') === measure.words > 3,
    },
    labelCountsNoSentence: {
      description: 'A label is judged by its words alone: it is never refused for its sentences',
      condition: ({ input: [measure], output }) => measure.place !== 'label' || output !== 'tooManySentences',
    },
    lineLongPastTenWordsOrTwoSentences: {
      description:
        "A line is too long exactly when it holds more than ten words or more than two sentences: one short sentence, or two very short ones ('No folders. Runs need one.')",
      condition: ({ input: [measure], output }) =>
        measure.place !== 'line' || (output !== 'fits') === (measure.words > 10 || measure.sentences > 2),
    },
    wordsSaidFirst: {
      description: 'A text over its place’s words is said to have too many words, whatever its sentences',
      condition: ({ input: [measure], output }) => measure.words <= (measure.place === 'label' ? 3 : 10) || output === 'tooManyWords',
    },
    wordsOnlyWhenOver: {
      description: 'A text is said to have too many words only when it holds more than its place’s words',
      condition: ({ input: [measure], output }) => output !== 'tooManyWords' || measure.words > (measure.place === 'label' ? 3 : 10),
    },
  },
});
export type LengthVerdict = Implementation<typeof lengthVerdictSpec>;
