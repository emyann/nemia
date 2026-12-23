/**
 * Whether a loop's work is sent back to take its base (agent-orchestrator, src/merge/merge.ts, `mergeTaken`), once nothing about the run
 * and its loop refuses it (`mergeAsk`): from the trial merge of the work onto the base, and whether the asker said why. With no words the
 * only thing to do there is the merge, so work that merges cleanly has nothing to be sent back for. With words (`nemia refresh --base
 * --message`) the work goes back for what they say, on the base as it is now, whether or not the merge conflicts.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What is read of a send-back of a loop's work. */
export type MergeTakenRead = {
  /** The trial merge of the work onto the base: `clean`, `conflicts`, or `unread` where the place could not say. */
  readonly trial: 'clean' | 'conflicts' | 'unread';
  /** The commit the base is at was read. */
  readonly base: boolean;
  /** The asker said what the work is sent back for. */
  readonly words: boolean;
};

/**
 * `ask`, the work is sent back; `unread`, the trial did not answer; `noBase`, the base's commit was not read; `nothing`, there is nothing
 * to do.
 */
export type MergeTakenAct = 'ask' | 'unread' | 'noBase' | 'nothing';

const mergeTakenSpec = spec<(read: MergeTakenRead) => MergeTakenAct>({
  ensures: {
    neverOnATrialNobodyCouldRead: {
      description: 'A trial merge the place could not make refuses the send-back, words or none: whether the base conflicts is not known',
      condition: ({ input: [r], output }) => (output === 'unread') === (r.trial === 'unread'),
    },
    neverWithoutTheBasesCommit: {
      description:
        'Where the trial answered and the commit of the base was not read, the send-back is refused: the work would be told no commit',
      condition: ({ input: [r], output }) => (output === 'noBase') === (r.trial !== 'unread' && !r.base),
    },
    sentBackForAConflictOrForWhatTheAskerSaid: {
      description: 'The work is sent back exactly where the base was read, and it conflicts with the base or the asker said what for',
      condition: ({ input: [r], output }) =>
        (output === 'ask') === (r.trial !== 'unread' && r.base && (r.trial === 'conflicts' || r.words)),
    },
  },
});
export type MergeTaken = Implementation<typeof mergeTakenSpec>;
