/** The questions the stories ask: one answer with a pick, several answers, and one with no pick. */
import type { Question } from '../src/facts/closeoutParts.ts';
import type { Frozen } from '../src/facts/frozen.ts';

/** A question that takes one answer, with a pick. */
export const KEEP: Frozen<Question> = {
  title: 'What does a finished run keep?',
  body: 'Its closeouts are read for months; its transcripts almost never.',
  options: [
    { label: 'Its closeouts', meaning: 'Each step says what it did; the transcripts go after a week.' },
    { label: 'Everything', meaning: 'Nothing is lost, and the store keeps growing by 2 GB a month.' },
  ],
  recommended: 'Its closeouts',
  multiple: false,
};

/** A question that takes several answers, two of them its picks. */
export const TOLD: Frozen<Question> = {
  title: 'Who is told before a record goes?',
  body: 'Any of them.',
  options: [
    { label: 'The run page', meaning: 'A line on the run it belongs to.' },
    { label: 'The feed', meaning: 'One entry a night, for all of them.' },
    { label: 'Nobody', meaning: 'The rule is written once, in the docs.' },
  ],
  recommended: ['The run page', 'The feed'],
  multiple: true,
};

/** A question its step has no pick for. */
export const NO_PICK: Frozen<Question> = {
  title: 'When does it start?',
  body: '',
  options: [
    { label: 'Tonight', meaning: 'The first records go at midnight.' },
    { label: 'Next month', meaning: 'After a month of the new page.' },
  ],
  recommended: null,
  multiple: false,
};

/** The option `label` of a series, as it is drawn. */
export const optionIn = (root: HTMLElement, label: string) => root.querySelector<HTMLElement>(`[data-option="${label}"]`)!;
