/**
 * The two checks a spelling of the feed's cursor is built from (agent-orchestrator, src/feed/spelling.ts, `digitsOnly` and `valueOf`),
 * each a loop over the characters of a word. A spec of their own, so that the cursor's contract (`feed-cursor.contract.ts`) takes what
 * they promise and reads no loop: what a word's characters are, digit by digit, is `src/feed/cursor.test.ts`'s. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const digitsOnlySpec = spec<(text: string) => boolean>({
  ensures: {
    emptyIsDigitsAlone: {
      description: 'A word of no character has none that is not a digit',
      condition: ({ input: [text], output }) => text !== '' || output === true,
    },
  },
});

/** `digitsOnly`'s type, which `src/feed/spelling.ts` takes: whether every character of a word is a decimal digit. */
export type DigitsOnlyOf = Implementation<typeof digitsOnlySpec>;

const valueOfSpec = spec<(digits: string) => number>({
  ensures: {
    neverNegative: {
      description: 'The value of a word read as a decimal is never below zero, whatever its characters',
      condition: ({ output }) => output >= 0,
    },
  },
});

/** `valueOf`'s type, which `src/feed/spelling.ts` takes: the value of a word read as a decimal, most significant digit first. */
export type ValueOfOf = Implementation<typeof valueOfSpec>;
