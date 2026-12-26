import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { page } from 'vitest/browser';
import { KEEP, TOLD } from '../../../.storybook/fixtures/gate';
import { AT_REST, chosenIn, GIVEN, QuestionsAt, readOnly, type QuestionsArgs } from '../../../.storybook/questionsAt';
import { recommendedDraft } from '@/lib/question-draft/questionDraft';

/** The questions a step asks in a phone's window: the tiles stay stacked, every word wraps, and nothing scrolls sideways. */
const meta: Meta<QuestionsArgs> = {
  title: 'Run/QuestionsNarrow',
  args: { ...AT_REST, width: 360 },
  render: (args) => <QuestionsAt {...args} />,
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => readOnly(canvasElement),
};
export default meta;

type Story = StoryObj<QuestionsArgs>;

/** Open, one that takes one answer and one that takes any. */
export const Open: Story = {
  args: { state: 'open', mayAnswer: true, questions: [KEEP, TOLD], draft: recommendedDraft([KEEP, TOLD], {}) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('fieldset[data-question]').length).toBe(2);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** Open, and another's to answer. */
export const NotYours: Story = { args: { state: 'open' } };

/** Settled: the chosen tiles, the person's words and the line of who answered. */
export const Settled: Story = {
  args: { questions: [KEEP, TOLD], given: GIVEN.several },
  play: async ({ canvasElement }) => {
    await readOnly(canvasElement);
    await expect(chosenIn(canvasElement)).toEqual(['Everything', 'The run page', 'Nobody']);
  },
};

/** Settled by none of these. */
export const NoneOfThese: Story = { args: { given: GIVEN.none } };

/** An approval from before answers were kept. */
export const WordsAlone: Story = { args: { given: GIVEN.words } };

/** On a try another has replaced. */
export const Superseded: Story = { args: { state: 'superseded' } };
