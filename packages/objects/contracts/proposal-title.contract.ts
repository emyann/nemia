/**
 * A proposal's title (objects, src/proposal.ts, `proposalTitleRefusal`): the one line a person reads a proposal by. A title is refused
 * where it is blank, where it holds a line break, and, where a most is given, where it is longer than that most, counted in UTF-16 code
 * units as JavaScript counts a string. A proposal made (`ProposalCreate`) is held to the most, `PROPOSAL_TITLE_MOST`; one stored
 * (`ProposalSpec`) to none, since the rewrite of a record of before titles takes an old reason's first sentence whatever its length.
 * The answer is the refusal's words, each naming the fix, or undefined where the title is taken.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether `title` holds a line break of either kind. */
const breaksLine = (title: string) => title.includes('\n') || title.includes('\r');

/** Whether `title` is blank: nothing but white space and line ends. */
const blank = (title: string) => title.trim() === '';

/** Whether `title` is longer than `most`, where a most is given. */
const overMost = (title: string, most: number | undefined) => most !== undefined && title.length > most;

const proposalTitleRefusalSpec = spec<(title: string, most: number | undefined) => string | undefined>({
  requires: ({ input: [, most] }) => most === undefined || most >= 1,
  ensures: {
    blankRefused: {
      description: 'A blank title is refused',
      condition: ({ input: [title], output }) => !blank(title) || output !== undefined,
    },
    lineBreakRefused: {
      description: 'A title that holds a line break is refused: a title is one line',
      condition: ({ input: [title], output }) => !breaksLine(title) || output !== undefined,
    },
    overMostRefused: {
      description: 'A title longer than the most given is refused',
      condition: ({ input: [title, most], output }) => !overMost(title, most) || output !== undefined,
    },
    takenOtherwise: {
      description: 'A title that is one line, not blank and within the most given (or of any length where none is) is taken',
      condition: ({ input: [title, most], output }) =>
        blank(title) || breaksLine(title) || overMost(title, most) || output === undefined,
    },
    refusalSaysSomething: {
      description: 'A refusal is said in words, never as an empty string',
      condition: ({ output }) => output === undefined || output.length > 0,
    },
  },
});

/** `proposalTitleRefusal`'s type, which `src/proposal.ts` takes. */
export type ProposalTitleRefusal = Implementation<typeof proposalTitleRefusalSpec>;
