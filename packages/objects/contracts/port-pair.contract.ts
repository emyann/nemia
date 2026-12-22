/**
 * Whether one thing of a seat is answered for on the other (objects, src/port-words.ts, `pairVerdict`): a verb, a flag or a positional of
 * the command line beside the tools of the MCP port and their keys, and a tool or a key of the port beside the words of the command line.
 * The table says of each either its counterpart or the reason it has none, and the port cannot lag the command line, nor the command line
 * the port, where every one of them is `said`.
 *
 * One verdict judges both directions: `paired` is whether the counterpart the table names is there, `why` the reason the table gives for
 * having none, null where it gives none. A reason kept once the counterpart is there is `stale`, so a reason goes in the change that
 * makes it untrue.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * How one thing of a seat stands: `said`, its counterpart is there or a reason says why it has none; `unsaid`, neither; `blank`, its reason
 * says nothing; `stale`, its reason says it has no counterpart, and it has one.
 */
export type PairVerdict = 'said' | 'unsaid' | 'blank' | 'stale';

/** Whether `why` is a reason a person can read. */
const reads = (why: string | null) => why !== null && why.trim() !== '';

const pairVerdictSpec = spec<(paired: boolean, why: string | null) => PairVerdict>({
  ensures: {
    neitherIsUnsaid: {
      description: 'What has no counterpart and no reason is unsaid, and nothing else is',
      condition: ({ input: [paired, why], output }) => (output === 'unsaid') === (!paired && why === null),
    },
    emptyReasonIsBlank: {
      description: 'A reason that says nothing is blank, whether the counterpart is there or not, and no other is',
      condition: ({ input: [, why], output }) => (output === 'blank') === (why !== null && !reads(why)),
    },
    reasonBesideCounterpartIsStale: {
      description: 'A reason for having no counterpart is stale exactly when the counterpart is there',
      condition: ({ input: [paired, why], output }) => (output === 'stale') === (paired && reads(why)),
    },
    oneOfTheTwoIsSaid: {
      description: 'A counterpart with no reason is said, and so is a reason with no counterpart',
      condition: ({ input: [paired, why], output }) => (paired ? why !== null : !reads(why)) || output === 'said',
    },
  },
});

/** `pairVerdict`'s type, which src/port-words.ts takes. */
export type PairVerdictOf = Implementation<typeof pairVerdictSpec>;
