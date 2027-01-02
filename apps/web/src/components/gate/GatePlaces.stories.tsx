import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';
import { ANSWERED, CARDS_ASKS, drawnIn, gateIn, narrow, Placed, pressIn, saysPress, type GateArgs } from '../../../.storybook/gate';
import { settled } from 'ui/stories/play';
import { budgets, gateHandlers } from '../../../.storybook/fixtures/gate';
import { CARDS } from 'ui/stories/asked';
import { KEEP } from 'ui/stories/questions';
import { user } from '../../../.storybook/gateRole';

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

const OWNER = user('owner');
const KIM = user('kim');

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
  args: { ...CARDS_ASKS, questions: [KEEP], place: 'part', width: 560, answered: ANSWERED },
  play: async ({ canvasElement }) => {
    await expect(drawnIn(canvasElement)).toEqual(['Changes', 'Questions', 'Budgets', 'word']);
    await expect(canvasElement.querySelector('[data-view-text], [data-count], [data-closeout-read]')).toBeNull();
    await expect(canvasElement.querySelector('[data-gate-head]')).toBeNull();
  },
};

/** In a step's part whose gate names a role: who holds it is said first, with no head, and a holder is given Hand on. */
export const RoleInAPart: Story = {
  args: { ...CARDS_ASKS, place: 'part', width: 560, role: { name: 'signer', holders: [OWNER, KIM] } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-gate-head]')).toBeNull();
    await expect(canvasElement.querySelector('[data-gate-role="signer"]')).toHaveTextContent('kim');
    await expect(gateIn(canvasElement).getByRole('button', { name: 'Hand on' })).toBeEnabled();
  },
};

/** A gate that names a role in a 360 px column: the role is a line of its head. */
export const RoleNarrow: Story = narrow({ role: { name: 'signer', holders: [OWNER, KIM] } });

/** Questions and cards at once: the press says the three things it does. */
export const QuestionsAndCards: Story = {
  args: { questions: [KEEP], changes: CARDS },
  play: async ({ canvasElement }) => {
    await saysPress(canvasElement, 'Answer, approve and file 2 cards');
  },
};

/** The caps with no measured run behind them: each bar has its cap alone, and says so. A cap typed moves the most it can still spend. */
export const BudgetsNotMeasured: Story = {
  args: { budgets: budgets(false) },
  play: async ({ canvasElement }) => {
    const still = () => canvasElement.querySelector('[data-still-to-spend]')!;
    await expect(still()).toHaveTextContent('$23.50');
    await expect(canvasElement.querySelector('[data-budget="implement"]')).toHaveTextContent('not measured yet');
    await expect(canvasElement.querySelector('[data-mark="median"], [data-mark="p90"], [data-median], [data-p90]')).toBeNull();
    const field = gateIn(canvasElement).getByRole('textbox', { name: 'The budget of implement, in dollars' });
    await userEvent.clear(field);
    await expect(pressIn(canvasElement)).toBeDisabled();
    await userEvent.type(field, '10');
    await expect(still()).toHaveTextContent('$17.50');
    await expect(pressIn(canvasElement)).toBeEnabled();
    await settled(canvasElement);
  },
};

export const BudgetsNotMeasuredNarrow: Story = { ...narrow({ budgets: budgets(false) }), play: BudgetsNotMeasured.play };

/** Try 2, which a person's answer asked for: the answer is one line, and opens whole. Its dialog's title says what is asked. */
export const EarlierAnswer: Story = {
  args: { answered: ANSWERED },
  play: async ({ canvasElement }) => {
    const fold = gateIn(canvasElement).getByRole('button', { name: /Your answer on try 1/ });
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(canvasElement.querySelector('[data-gate-eyebrow]')).toHaveTextContent('Try 2');
  },
};

export const EarlierAnswerNarrow: Story = narrow({ answered: ANSWERED });
