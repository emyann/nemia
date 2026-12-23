/**
 * What the Decide section draws (`decideShown`, src/lib/decide.ts) by where its read stands, so it says that there is nothing to decide
 * only once the api has said so of the run as it is now, and marks a decision read for an earlier state of the run as being read again.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The api's answer the section holds: whether it holds a decision, rather than `running` or `nothing` (`isDecidable`), and whether it was
 * read for the run as it stands now, rather than kept from an earlier state of it while the next one is read.
 */
export type HeldAnswer = { readonly decision: boolean; readonly current: boolean };

/**
 * Where the section's read stands: whether the run has something to ask the api about (`decidableRun`), whether the read failed, and the
 * answer held, null while none has come.
 */
export type DecideRead = { readonly asked: boolean; readonly failed: boolean; readonly answer: HeldAnswer | null };

/**
 * What the section draws: that there is nothing to decide, the read's trouble, the shape of what is coming, an earlier decision marked as
 * being read again, or the decision.
 */
export type DecideShown = 'nothing' | 'trouble' | 'reading' | 'rereading' | 'decision';

/** Whether the read is out or answered: it was asked for, and did not fail. */
const stands = (read: DecideRead) => read.asked && !read.failed;

const decideShownSpec = spec<(read: DecideRead) => DecideShown>({
  ensures: {
    nothingOnlyWhenSoNow: {
      description:
        'It says there is nothing to decide exactly when the run has nothing to ask about, or the api answered so of the run as it stands',
      condition: ({ input: [read], output }) =>
        (output === 'nothing') ===
        (!read.asked || (!read.failed && read.answer !== null && read.answer.current && !read.answer.decision)),
    },
    aFailedReadIsSaid: {
      description: 'It draws the trouble exactly when a read it asked for failed',
      condition: ({ input: [read], output }) => (output === 'trouble') === (read.asked && read.failed),
    },
    aDecisionIsOfNow: {
      description: 'It draws a decision unmarked exactly when the answer held is one, read for the run as it stands',
      condition: ({ input: [read], output }) =>
        (output === 'decision') === (stands(read) && read.answer !== null && read.answer.current && read.answer.decision),
    },
    anEarlierDecisionIsMarked: {
      description: 'It keeps a decision of an earlier state, marked as being read again, exactly while the next one is read',
      condition: ({ input: [read], output }) =>
        (output === 'rereading') === (stands(read) && read.answer !== null && !read.answer.current && read.answer.decision),
    },
    readingWhileNothingIsKnown: {
      description: 'It draws the shape of what is coming exactly while the read is out and no decision is held',
      condition: ({ input: [read], output }) =>
        (output === 'reading') === (stands(read) && (read.answer === null || (!read.answer.current && !read.answer.decision))),
    },
  },
});

/** `decideShown`'s type, which src/lib/decide.ts takes. */
export type DecideShownOf = Implementation<typeof decideShownSpec>;
