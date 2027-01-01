/**
 * Whether two versions of a top-level frontmatter key say the same (agent-orchestrator, src/factory/upgrade/same-key.ts), as a factory's
 * upgrade asks of a key merged three ways: the same text always does, and another text does only where both of Nemia's readings of it and
 * its comments agree, so a difference of spelling alone asks a person nothing. Neither reading is enough: YAML's own values read `1.10` as
 * `1.1`, and the words as written read `"true"` as `true`.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One version of a key: its `text` as the file writes it, and what it reads as, none where it does not parse: `values`, YAML's own values
 * (`frontmatterValues`); `words`, each scalar the string written (`readFrontmatter`); and `comments`, each with its place. Each is
 * written as one string, equal where what it says is.
 */
export type KeyVersion = { text: string; read: { values: string; words: string; comments: string } | undefined };

const sameKeySpec = spec<(a: KeyVersion | undefined, b: KeyVersion | undefined) => boolean>({
  ensures: {
    absentOnBothIsSame: {
      description: 'A key neither side has is the same on both',
      condition: ({ input: [a, b], output }) => a !== undefined || b !== undefined || output,
    },
    absentOnOneDiffers: {
      description: 'A key only one side has is never the same, whatever it holds',
      condition: ({ input: [a, b], output }) => (a === undefined) === (b === undefined) || !output,
    },
    sameTextIsSame: {
      description: 'The same text is the same, one that does not parse included',
      condition: ({ input: [a, b], output }) => a === undefined || b === undefined || a.text !== b.text || output,
    },
    unreadComparesAsText: {
      description: 'Where a side does not parse, another text is another value',
      condition: ({ input: [a, b], output }) =>
        a === undefined || b === undefined || a.text === b.text || (a.read !== undefined && b.read !== undefined) || !output,
    },
    otherValuesDiffer: {
      description: 'Two texts YAML reads as other values differ, such as true and "true"',
      condition: ({ input: [a, b], output }) =>
        a?.read === undefined || b?.read === undefined || a.text === b.text || a.read.values === b.read.values || !output,
    },
    otherWordsDiffer: {
      description: 'Two texts whose words are written otherwise differ, such as 1.10 and 1.1',
      condition: ({ input: [a, b], output }) =>
        a?.read === undefined || b?.read === undefined || a.text === b.text || a.read.words === b.read.words || !output,
    },
    otherCommentsDiffer: {
      description: 'Two texts whose comments differ are not the same, so no comment is lost without a question',
      condition: ({ input: [a, b], output }) =>
        a?.read === undefined || b?.read === undefined || a.text === b.text || a.read.comments === b.read.comments || !output,
    },
    otherSpellingIsSame: {
      description: 'Two texts with the same values, the same words and the same comments are the same, however they are spelled',
      condition: ({ input: [a, b], output }) =>
        a?.read === undefined ||
        b?.read === undefined ||
        a.read.values !== b.read.values ||
        a.read.words !== b.read.words ||
        a.read.comments !== b.read.comments ||
        output,
    },
  },
});
/** `sameKey`'s type, which `src/factory/upgrade/same-key.ts` takes. */
export type SameKey = Implementation<typeof sameKeySpec>;
