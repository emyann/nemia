/**
 * The words given with a decline of a proposal (objects, src/proposal.ts, `declineWordsRefusal`): why it was declined, which the agent
 * that proposed reads on the proposal and anyone reads on the feed. They are optional, so a decline that gives none is never judged here;
 * words that are given are refused where they are blank, since a blank reason says nothing and would read as one, and where they are longer
 * than `most`, counted in UTF-16 code units as JavaScript counts a string, since they are said whole on one line of the feed. A line break
 * is taken. The api's body (`ProposalDecline`) and `nemia proposals decline --message` ask the same function, so the two refuse alike. The
 * answer is the refusal's words, each naming the fix, or undefined where the words are taken.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether `words` are blank: nothing but white space and line ends. */
const blank = (words: string) => words.trim() === '';

const declineWordsRefusalSpec = spec<(words: string, most: number) => string | undefined>({
  requires: ({ input: [, most] }) => most >= 1,
  ensures: {
    blankRefused: {
      description: 'Blank words are refused: a decline that says nothing leaves them out',
      condition: ({ input: [words], output }) => !blank(words) || output !== undefined,
    },
    overMostRefused: {
      description: 'Words longer than the most given are refused',
      condition: ({ input: [words, most], output }) => words.length <= most || output !== undefined,
    },
    takenOtherwise: {
      description: 'Words that say something and are within the most given are taken, on one line or several',
      condition: ({ input: [words, most], output }) => blank(words) || words.length > most || output === undefined,
    },
    refusalSaysSomething: {
      description: 'A refusal is said in words, never as an empty string',
      condition: ({ output }) => output === undefined || output.length > 0,
    },
  },
});

/** `declineWordsRefusal`'s type, which `src/proposal.ts` takes. */
export type DeclineWordsRefusal = Implementation<typeof declineWordsRefusalSpec>;
