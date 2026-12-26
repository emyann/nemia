import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { KEEP, NO_PICK, TOLD } from '../../../.storybook/fixtures/gate';
import { AT_REST, chosenIn, GIVEN, optionIn, QuestionsAt, readOnly, type QuestionsArgs } from '../../../.storybook/questionsAt';
import { recommendedDraft } from '@/lib/question-draft/questionDraft';

/**
 * The questions a step asks, one part whatever they stand for: pressed while they wait on the viewer, read while they wait on another,
 * the chosen tiles framed once settled. The tile pressed and the one it leaves move once, from the press; nothing else moves.
 */
const meta: Meta<QuestionsArgs> = {
  title: 'Run/Questions',
  args: AT_REST,
  render: (args) => <QuestionsAt {...args} />,
};
export default meta;

type Story = StoryObj<QuestionsArgs>;

/** Open, its pick chosen for the viewer: another option takes the choice, a way out takes it back and opens a box for words. */
export const Open: Story = {
  args: { state: 'open', mayAnswer: true, draft: recommendedDraft([KEEP], {}) },
  play: async ({ canvasElement, userEvent }) => {
    await expect(canvasElement.querySelectorAll('[data-tile-note]').length).toBe(1);
    await userEvent.click(optionIn(canvasElement, 'Everything'));
    await expect(optionIn(canvasElement, 'Everything')).toHaveAttribute('data-selected', 'true');
    await expect(optionIn(canvasElement, 'Its closeouts')).not.toHaveAttribute('data-selected');
    await expect(canvasElement.querySelector('[data-own]')).toBeNull();
    await userEvent.click(canvasElement.querySelector<HTMLElement>('[data-way="else"]')!);
    await expect(optionIn(canvasElement, 'Everything')).not.toHaveAttribute('data-selected');
    await expect(canvasElement.querySelector('[data-own]')).not.toBeNull();
    await userEvent.click(optionIn(canvasElement, 'Its closeouts'));
    await expect(canvasElement.querySelector('[data-own]'), 'a choice closes the empty box').toBeNull();
  },
};

/** Several, the second taking any of its options and the third with no pick: numbered, and words added beside a choice on request. */
export const OpenSeveral: Story = {
  args: { state: 'open', mayAnswer: true, questions: [KEEP, TOLD, NO_PICK], draft: recommendedDraft([KEEP, TOLD, NO_PICK], {}) },
  play: async ({ canvasElement, userEvent }) => {
    const told = canvasElement.querySelector<HTMLElement>(`fieldset[data-question="${TOLD.title}"]`)!;
    await userEvent.click(optionIn(told, 'Nobody'));
    await expect(told.querySelectorAll('[data-option][data-selected]').length).toBe(3);
    await userEvent.click(told.querySelector<HTMLElement>('[data-way="none"]')!);
    await expect(told.querySelectorAll('[data-option][data-selected]').length, 'none of these takes the checks back').toBe(0);
    await userEvent.click(optionIn(told, 'The feed'));
    const last = canvasElement.querySelector<HTMLElement>(`fieldset[data-question="${NO_PICK.title}"]`)!;
    await expect(last.querySelector('[data-selected]'), 'nothing is chosen where it has no pick').toBeNull();
    await userEvent.click(last.querySelector<HTMLElement>('[data-add-words]')!);
    await expect(last.querySelector('textarea')).toHaveFocus();
  },
};

/** Open, and another's to answer: the options and the pick, nothing to press. */
export const NotYours: Story = {
  args: { state: 'open' },
  play: async ({ canvasElement }) => {
    await readOnly(canvasElement);
    await expect(optionIn(canvasElement, 'Its closeouts')).toHaveTextContent('Its pick');
    await expect(chosenIn(canvasElement)).toEqual([]);
  },
};

/** Settled: the tile chosen is framed and said so, then who answered, when, and with what note. */
export const Settled: Story = {
  args: { given: GIVEN.one },
  play: async ({ canvasElement }) => {
    await readOnly(canvasElement);
    await expect(chosenIn(canvasElement)).toEqual(['Its closeouts']);
    await expect(optionIn(canvasElement, 'Its closeouts')).toHaveTextContent('Its pick · chosen');
    await expect(canvasElement.querySelector('[data-given]')).toHaveTextContent(
      /^Answered by operator, .*\d.*, with the note “Keep the pictures too\.”$/,
    );
  },
};

/** Settled over several: what the person chose against the pick, their own words quoted, and one line under the last. */
export const SettledSeveral: Story = {
  args: { questions: [KEEP, TOLD], given: GIVEN.several },
  play: async ({ canvasElement }) => {
    await readOnly(canvasElement);
    await expect(chosenIn(canvasElement)).toEqual(['Everything', 'The run page', 'Nobody']);
    await expect(optionIn(canvasElement, 'Its closeouts'), 'the pick, not chosen').not.toHaveTextContent('chosen');
    await expect(canvasElement.querySelector('[data-own-said]')).toHaveTextContent('“Until the disk is half full.”');
    await expect(canvasElement.querySelectorAll('[data-given]').length).toBe(1);
  },
};

/** Settled by none of these, with the person's words. */
export const NoneOfThese: Story = {
  args: { given: GIVEN.none },
  play: async ({ canvasElement }) => {
    await readOnly(canvasElement);
    await expect(chosenIn(canvasElement)).toEqual([]);
    await expect(canvasElement.querySelector('[data-way-taken="none"]')).toHaveTextContent('None of these · chosen');
  },
};

/** An approval from before answers were kept: nothing is marked chosen, and its words are drawn as they were given. */
export const WordsAlone: Story = {
  args: { given: GIVEN.words },
  play: async ({ canvasElement }) => {
    await readOnly(canvasElement);
    await expect(chosenIn(canvasElement)).toEqual([]);
    await expect(canvasElement.querySelector('[data-given]')).toHaveTextContent(/^Approved by operator/);
    await expect(canvasElement.querySelector('[data-given-words]')).toHaveTextContent(
      'Keep the closeouts, and drop the transcripts after a week.',
    );
  },
};

/** On a try another has replaced: the options and the pick, and nothing said of an answer. */
export const Superseded: Story = {
  args: { state: 'superseded' },
  play: async ({ canvasElement }) => {
    await readOnly(canvasElement);
    await expect(canvasElement.querySelector('[data-given]')).toBeNull();
  },
};

/** Not given yet: a dash. */
export const Pending: Story = {
  args: { state: 'pending' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-dash]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-question]')).toBeNull();
  },
};
