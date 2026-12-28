/** What the stories of the questions part share: the part in the view's container at a width, its draft kept as a gate keeps it. */
import { useState } from 'react';
import { expect } from 'storybook/test';
import { Questions } from '@/components/catalog';
import type { Question } from '../src/lib/closeoutParts';
import type { Frozen } from '@/lib/frozen';
import type { Draft } from '@/lib/question-draft/questionDraft';
import type { ViewApproval, ViewContext } from '@/lib/viewContext';
import { KEEP, TOLD } from './fixtures/gate';
import { contextOf } from './fixtures/viewContext';

/** What a story draws: the questions, how they stand, whether the viewer may answer, the draft it starts from, the approval, the width. */
export type QuestionsArgs = {
  questions: readonly Frozen<Question>[];
  state: ViewContext['state'];
  mayAnswer: boolean;
  draft: Draft;
  given: ViewApproval | null;
  width: number;
};

/** The questions a story draws, settled unless it says otherwise. */
export const AT_REST: QuestionsArgs = { questions: [KEEP], state: 'settled', mayAnswer: false, draft: {}, given: null, width: 720 };

/** The part at a width, each press kept in the story's own draft. */
export function QuestionsAt({ questions, state, mayAnswer, draft, given, width }: QuestionsArgs) {
  const [now, setNow] = useState(draft);
  const context = contextOf({ state, data: { draft: now, given }, does: { answer: mayAnswer ? setNow : null } });
  return (
    <div className="@container/view" style={{ width, maxWidth: '100%' }}>
      <Questions field="open" questions={questions} context={context} />
    </div>
  );
}

/** An approval of the operator's, given at one time, with what a story says of it. */
const approved = (over: Partial<ViewApproval>) =>
  ({
    try: 1,
    at: '2026-10-12T16:46:00.000Z',
    message: null,
    actor: { kind: 'user', user: 'operator' },
    ...over,
  }) satisfies ViewApproval;

/** The approvals the stories settle by: one answer with a note, several with words, none of these, and words given with no answers. */
export const GIVEN = {
  one: approved({ answers: [{ question: KEEP.title, chose: ['Its closeouts'] }], note: 'Keep the pictures too.' }),
  several: approved({
    answers: [
      { question: KEEP.title, chose: ['Everything'], own: 'Until the disk is half full.' },
      { question: TOLD.title, chose: ['The run page', 'Nobody'] },
    ],
  }),
  none: approved({ answers: [{ question: KEEP.title, chose: [], none: true, own: 'Ask again once a month has passed.' }] }),
  words: approved({ message: 'Keep the closeouts, and drop the transcripts after a week.' }),
};

/** The option `label` of a series, as it is drawn. */
export const optionIn = (root: HTMLElement, label: string) => root.querySelector<HTMLElement>(`[data-option="${label}"]`)!;

/** That the questions are read only and nothing scrolls sideways. */
export async function readOnly(root: HTMLElement) {
  await expect(root.querySelector('input, textarea, button'), 'nothing to press').toBeNull();
  await expect(root.querySelector('[data-way]'), 'no way out offered').toBeNull();
  await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
}

/** The labels drawn as chosen, in the order asked. */
export const chosenIn = (root: HTMLElement) =>
  [...root.querySelectorAll('li[data-chosen]')].map((option) => option.getAttribute('data-option'));
