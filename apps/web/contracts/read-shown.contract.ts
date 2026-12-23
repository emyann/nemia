/**
 * What a place draws of a read (`readShown`, src/lib/readShown.ts) by where that read stands, so it says that there is nothing only once
 * the api has said so of what is asked now, and marks content kept from what was asked before as being read again. It is the rule of
 * DESIGN.md, *Waits*, for a first read and a re-read, wherever a place keeps the earlier answer while the next one is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The api's answer a place holds: whether it holds something to draw, rather than nothing (no decision, no row), and whether it was read
 * for what is asked now, rather than kept from what was asked before while the next one is read.
 */
export type ReadAnswer = { readonly content: boolean; readonly current: boolean };

/**
 * Where a place's read stands: whether there is something to ask the api about, whether the read failed, and the answer held, null while
 * none has come.
 */
export type ReadStand = { readonly asked: boolean; readonly failed: boolean; readonly answer: ReadAnswer | null };

/**
 * What the place draws: that there is nothing, the read's trouble, the shape of what is coming, the earlier content marked as being read
 * again, or the content.
 */
export type ReadShown = 'nothing' | 'trouble' | 'reading' | 'rereading' | 'content';

/** Whether the read is out or answered: it was asked for, and did not fail. */
const stands = (read: ReadStand) => read.asked && !read.failed;

const readShownSpec = spec<(read: ReadStand) => ReadShown>({
  ensures: {
    nothingOnlyWhenSoNow: {
      description: 'It says there is nothing exactly when there is nothing to ask about, or the api answered so of what is asked now',
      condition: ({ input: [read], output }) =>
        (output === 'nothing') === (!read.asked || (!read.failed && read.answer !== null && read.answer.current && !read.answer.content)),
    },
    aFailedReadIsSaid: {
      description: 'It draws the trouble exactly when a read it asked for failed',
      condition: ({ input: [read], output }) => (output === 'trouble') === (read.asked && read.failed),
    },
    contentUnmarkedIsOfNow: {
      description: 'It draws content unmarked exactly when the answer held has some, read for what is asked now',
      condition: ({ input: [read], output }) =>
        (output === 'content') === (stands(read) && read.answer !== null && read.answer.current && read.answer.content),
    },
    earlierContentIsMarked: {
      description: 'It keeps the content of an earlier ask, marked as being read again, exactly while the next one is read',
      condition: ({ input: [read], output }) =>
        (output === 'rereading') === (stands(read) && read.answer !== null && !read.answer.current && read.answer.content),
    },
    readingWhileNothingIsKnown: {
      description: 'It draws the shape of what is coming exactly while the read is out and no content is held',
      condition: ({ input: [read], output }) =>
        (output === 'reading') === (stands(read) && (read.answer === null || (!read.answer.current && !read.answer.content))),
    },
  },
});

/** `readShown`'s type, which src/lib/readShown.ts takes. */
export type ReadShownOf = Implementation<typeof readShownSpec>;
