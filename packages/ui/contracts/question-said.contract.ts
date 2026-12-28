/**
 * What a question shows as answered (`questionSaidOf`, src/facts/question-draft/questionSaid.ts): the viewer's own draft while they may
 * answer it, what the approval recorded once it is settled, and nothing otherwise, so the asker's pick never reads as a person's choice.
 * The one part that draws a question reads its chosen options, its way out and its words from here, whatever its state.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { DraftEntry } from './question-draft.contract.ts';
import type { ViewStand } from './view-state.contract.ts';

/** An answer as the approval recorded it (`gate.approval.answers`, objects' `GateAnswers`), its title aside. */
export type AnswerGiven = { readonly chose: readonly string[]; readonly own?: string; readonly none?: boolean };

/** Whether two lists hold the same labels in the same order. */
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((label, i) => b[i] === label);

/** What a question reads of how it stands: its state, and whether the viewer may answer it. */
type Stand = Pick<ViewStand, 'state' | 'answer'>;

/** Whether an answer was recorded that the question shows: it is settled, and the approval holds one. */
const shows = (stand: Stand, given: AnswerGiven | null) => stand.state === 'settled' && given !== null;

const questionSaidOfSpec = spec<(stand: Stand, draft: DraftEntry, given: AnswerGiven | null) => DraftEntry>({
  /** Only what is open is answered (`viewStandOf`'s `answeredOnlyWhereOpen`). */
  requires: ({ input: [stand] }) => !stand.answer || stand.state === 'open',
  ensures: {
    theirDraftWhileTheyAnswer: {
      description: 'Who may answer sees their own draft, choices, words and way out',
      condition: ({ input: [stand, draft], output }) =>
        !stand.answer || (same(output.chose, draft.chose) && output.own === draft.own && output.way === draft.way),
    },
    whatWasGivenOnceSettled: {
      description: 'A settled question with a recorded answer shows the labels chosen and the words given',
      condition: ({ input: [stand, , given], output }) =>
        !shows(stand, given) || given === null || (same(output.chose, given.chose) && output.own === (given.own ?? '')),
    },
    noneOnlyWhereRecorded: {
      description: 'A settled question says none of these exactly where the answer recorded it, and no other way out',
      condition: ({ input: [stand, , given], output }) =>
        !shows(stand, given) || given === null || output.way === (given.none === true ? 'none' : null),
    },
    nothingElseIsSaid: {
      description: 'A question the viewer may not answer, with no recorded answer to show, shows none: no choice, no words, no way out',
      condition: ({ input: [stand, , given], output }) =>
        stand.answer || shows(stand, given) || (output.chose.length === 0 && output.own === '' && output.way === null),
    },
  },
});

/** `questionSaidOf`'s type, which src/facts/question-draft/questionSaid.ts takes. */
export type QuestionSaidOf = Implementation<typeof questionSaidOfSpec>;
