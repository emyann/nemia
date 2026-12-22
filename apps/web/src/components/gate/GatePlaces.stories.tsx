import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';
import { ANSWERED, CARDS_ASKS, gateIn, narrow, Placed, pressIn, saysPress, type GateArgs } from '../../../.storybook/gate';
import { settled } from '../../../.storybook/play';
import { budgets, CARDS, gateHandlers, KEEP } from '../../../.storybook/fixtures/gate';

/** The gate where another place draws it, and with what only some gates have: caps no run measured, an earlier answer. */
const meta: Meta<GateArgs> = {
  title: 'Run/GatePlaces',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { place: 'sheet', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** On the run's page: the whole gate but the run's title, which the page has. */
export const OnTheRunPage: Story = {
  args: { ...CARDS_ASKS, place: 'page' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-gate-eyebrow]')).not.toBeNull();
    await expect(canvasElement.textContent).not.toMatch(/Drop what a finished run no longer needs/);
  },
};

/** In Nemia's chat: the whole gate, with nothing to close. */
export const InTheChat: Story = {
  args: { ...CARDS_ASKS, place: 'chat', width: 480 },
  play: async ({ canvasElement }) => {
    await expect(gateIn(canvasElement).queryByRole('button', { name: 'Close' })).toBeNull();
    await expect(canvasElement.textContent).toMatch(/Drop what a finished run no longer needs/);
  },
};

/** In a step's part, which says the rest itself: what to do, what to decide, the budgets and the word. */
export const InAPart: Story = {
  args: { ...CARDS_ASKS, place: 'part', width: 560, answered: ANSWERED },
  play: async ({ canvasElement }) => {
    const drawn = [...canvasElement.querySelectorAll('[data-gate-section]')].map((s) => s.getAttribute('data-gate-section'));
    await expect(drawn).toEqual(['to-do', 'decide', 'budgets', 'word']);
    await expect(canvasElement.querySelector('[data-gate-head]')).toBeNull();
  },
};

/** Questions and cards at once: the press says the three things it does. */
export const QuestionsAndCards: Story = {
  args: { questions: [KEEP], changes: CARDS },
  play: async ({ canvasElement }) => {
    await saysPress(canvasElement, 'Answer, approve and file 2 cards');
  },
};

/** The caps with no measured run behind them: a dash where a figure would be. A cap typed moves the most it can still spend. */
export const BudgetsNotMeasured: Story = {
  args: { budgets: budgets(false) },
  play: async ({ canvasElement }) => {
    const still = () => canvasElement.querySelector('[data-still-to-spend]')!;
    await expect(still()).toHaveTextContent('$23.50');
    await expect(canvasElement.querySelector('[data-budget="implement"] [data-median]')).toHaveTextContent('—');
    const field = gateIn(canvasElement).getByRole('textbox', { name: 'The budget of implement, in dollars' });
    await userEvent.clear(field);
    await expect(pressIn(canvasElement)).toBeDisabled();
    await userEvent.type(field, '10');
    await expect(still()).toHaveTextContent('$17.50');
    await expect(pressIn(canvasElement)).toBeEnabled();
    await settled(canvasElement);
  },
};

export const BudgetsNotMeasuredNarrow: Story = narrow({ budgets: budgets(false) });

/** Try 2, which a person's answer asked for: the answer is one line, and opens whole. */
export const EarlierAnswer: Story = {
  args: { answered: ANSWERED },
  play: async ({ canvasElement }) => {
    const fold = gateIn(canvasElement).getByRole('button', { name: /Your answer on try 1/ });
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(canvasElement.querySelector('[data-gate-eyebrow]')).toHaveTextContent('Approve design · try 2');
  },
};

export const EarlierAnswerNarrow: Story = narrow({ answered: ANSWERED });
