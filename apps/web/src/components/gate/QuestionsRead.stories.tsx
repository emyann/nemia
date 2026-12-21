import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { Question } from '@/lib/api/tries';
import type { Frozen } from '@/lib/frozen';
import { QuestionsRead } from './QuestionsRead';

/** A closeout's questions read-only: a field's widget and a closeout's view draw them so, with no control in them. */
const meta: Meta<{ questions: Frozen<Question>[]; headed: boolean }> = {
  title: 'Run/QuestionsRead',
  args: {
    headed: true,
    questions: [
      {
        title: 'Keep the frozen-run read?',
        body: 'A run frozen before this change still holds the cards shape.',
        options: [
          { label: 'keep', meaning: 'Old runs stay readable; one former schema stays.' },
          { label: 'drop', meaning: 'No former schema; a run frozen before reads as unread.' },
        ],
        recommended: 'keep',
        multiple: false,
      },
    ],
  },
  render: ({ questions, headed }) => <QuestionsRead field="open" headed={headed} questions={questions} />,
};
export default meta;

/** One question under its field's name: its options as tiles, the recommended one tagged, nothing to press. */
export const Named: StoryObj<{ questions: Frozen<Question>[]; headed: boolean }> = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('input, textarea, button')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-recommended]').length).toBe(1);
  },
};
