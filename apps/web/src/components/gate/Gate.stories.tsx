import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { CutFrame } from '@/components/look';
import { settled } from '../../../.storybook/play';
import {
  budgets,
  CARDS,
  gateHandlers,
  gateRun,
  gateSent,
  KEEP,
  NO_PICK,
  REFUSED,
  TOLD,
  WIDENING,
  type GateAsks,
} from '../../../.storybook/fixtures/gate';
import { clientFor } from '../../../.storybook/fixtures/runPage';
import { NOW } from '../../../.storybook/fixtures/steps';
import { Gate, type GatePlace } from './Gate';

/** What a story draws: what its gate asks, the place that draws it, and the width it has. */
type Args = GateAsks & { place: GatePlace; width: number };

/** The gate in the frame its place gives it; a step's part draws it in its own, so here in none. */
function Placed({ place, width, ...asks }: Args) {
  const run = gateRun(asks);
  const gate = <Gate run={run} step={run.steps[0]} place={place} now={NOW} {...(place === 'sheet' ? { onClose: () => undefined } : {})} />;
  return (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%' }}>
        {place === 'part' ? (
          gate
        ) : (
          <CutFrame hue="yours" size={24} className="w-full">
            <div className={width < 480 ? 'p-4' : 'p-6'}>{gate}</div>
          </CutFrame>
        )}
      </div>
    </QueryClientProvider>
  );
}

/**
 * A step at its gate, a story a state, each wide and in a 360 px column, then one for each place that draws it. What moves: a fold opens,
 * Send back opens in place, and the count in the press rolls when a card is unticked.
 */
const meta: Meta<Args> = {
  title: 'Run/Gate',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { place: 'sheet', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<Args>;

const gateIn = (root: HTMLElement) => within(within(root).getByRole('region', { name: 'The gate of design' }));
const pressIn = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-gate-press]')!;

/** What the press says, its rolled-out figure aside. */
const saysPress = (root: HTMLElement, words: string) =>
  waitFor(() => expect(within(root).getByRole('button', { name: words })).toBe(pressIn(root)));

/** Nothing of the gate is wider than its frame's inside: what holds it never scrolls sideways. */
const fits = async (root: HTMLElement) => {
  const holder = root.querySelector('[data-gate]')!.closest('.p-4')!;
  await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
};

/** In the 360 px column: a story's asks, and nothing scrolling sideways. */
const narrow = (args: Partial<Args>) =>
  ({
    args: { ...args, width: 360 },
    play: async ({ canvasElement }) => {
      await fits(canvasElement);
    },
  }) satisfies Story;

const CARDS_ASKS = { changes: CARDS, budgets: budgets(true) };
const QUESTIONS_ASKS = { questions: [KEEP, TOLD], budgets: budgets(true) };

/** Two cards to file: each ticked, the press saying it files them, in the order a person decides. */
export const Cards: Story = {
  args: CARDS_ASKS,
  play: async ({ canvasElement }) => {
    await saysPress(canvasElement, 'Approve and file 2 cards');
    const order = [...canvasElement.querySelectorAll('[data-gate-section]')].map((s) => s.getAttribute('data-gate-section'));
    await expect(order).toEqual(['to-do', 'decide', 'hands-on', 'budgets', 'word']);
    await expect(canvasElement.querySelectorAll('[data-cut-frame]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-layer="policy"]'), 'no policy').toBeNull();
    await expect(canvasElement.textContent, 'no command line').not.toMatch(/approve r-1 design/);
  },
};
export const CardsNarrow: Story = narrow(CARDS_ASKS);

/** One card unticked: the press counts the other, the card is named as declined, and the approval declines exactly it. */
export const CardDeclined: Story = {
  args: CARDS_ASKS,
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    await userEvent.click(gate.getByRole('checkbox', { name: `File: ${CARDS[1].title}` }));
    await saysPress(canvasElement, 'Approve and file 1 card');
    await expect(canvasElement.querySelector('[data-gate-declined]')).toHaveTextContent(CARDS[1].title);
    await expect(canvasElement.querySelector('[data-gate-declined]')).not.toHaveTextContent(CARDS[0].title);
    await waitFor(() => expect(canvasElement.querySelector('[data-rolling-count]')).toHaveAttribute('data-rolling-count', 'still'));
    await settled(canvasElement);
  },
};
export const CardDeclinedNarrow: Story = { ...CardDeclined, args: { ...CARDS_ASKS, width: 360 } };

/** That approval sent: it declines the unticked card and no other, and the gate says it was taken. */
export const CardDeclinedSent: Story = {
  args: CARDS_ASKS,
  play: async ({ canvasElement }) => {
    await userEvent.click(gateIn(canvasElement).getByRole('checkbox', { name: `File: ${CARDS[1].title}` }));
    await userEvent.click(pressIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-gate="taken"]')).not.toBeNull());
    await expect(gateSent.approve).toEqual({ declined: [{ node: CARDS[1].node, name: CARDS[1].name }] });
    await settled(canvasElement);
  },
};

/** Two questions, their picks made: the press answers and approves. */
export const Questions: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await saysPress(canvasElement, 'Answer and approve');
    await expect(canvasElement.querySelectorAll('[data-option][data-selected="true"]')).toHaveLength(3);
  },
};
export const QuestionsNarrow: Story = narrow(QUESTIONS_ASKS);

/** The picks approved as they stand: the approval carries each of them. */
export const QuestionsSent: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await userEvent.click(pressIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-gate="taken"]')).not.toBeNull());
    await expect(gateSent.approve).toEqual({
      answers: [
        { question: KEEP.title, chose: ['Its closeouts'] },
        { question: TOLD.title, chose: ['The run page', 'The feed'] },
      ],
    });
    await settled(canvasElement);
  },
};

/** A question with no pick holds the press, which says which is left; answered, it can be pressed. */
export const NoPick: Story = {
  args: { questions: [KEEP, NO_PICK] },
  play: async ({ canvasElement }) => {
    await expect(pressIn(canvasElement)).toBeDisabled();
    await expect(canvasElement.querySelector('[data-gate-waits]')).toHaveTextContent(NO_PICK.title);
    await expect(canvasElement.querySelector('[data-gate-waits]')).not.toHaveTextContent(KEEP.title);
    await userEvent.click(gateIn(canvasElement).getByRole('radio', { name: /Tonight/ }));
    await expect(pressIn(canvasElement)).toBeEnabled();
    await userEvent.click(gateIn(canvasElement).getByRole('radio', { name: /Tonight/ }));
    await settled(canvasElement);
  },
};
export const NoPickNarrow: Story = narrow({ questions: [KEEP, NO_PICK] });

/** Neither cards nor questions: it asks nothing, and the press approves. The session's facts open, and so does the whole closeout. */
export const NothingAsked: Story = {
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    await saysPress(canvasElement, 'Approve');
    await expect(canvasElement.querySelector('[data-gate-section="to-do"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-gate-section="budgets"]')).toBeNull();
    await userEvent.click(gate.getByRole('button', { name: 'Session' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-gate-session] [data-fact]')).toHaveLength(5));
    await userEvent.click(gate.getByRole('button', { name: 'Session' }));
    await userEvent.click(gate.getByRole('button', { name: 'Read the spec' }));
    const reader = await waitFor(() => within(document.body).getByRole('dialog'));
    await expect(reader.textContent).toMatch(/A run a person pinned keeps everything/);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
    await settled(canvasElement);
  },
};
export const NothingAskedNarrow: Story = narrow({});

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

const WIDENING_ASKS = { changes: [CARDS[0], WIDENING] };

/** A change that widens access starts unanswered and holds the press; Yes and No exclude each other. */
export const Widening: Story = {
  args: WIDENING_ASKS,
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    const [yes, no] = ['Yes', 'No'].map((word) => gate.getByRole('checkbox', { name: `${word}: ${WIDENING.title}` }));
    await expect(yes).not.toBeChecked();
    await expect(no).not.toBeChecked();
    await expect(pressIn(canvasElement)).toBeDisabled();
    await expect(canvasElement.querySelector('[data-gate-waits]')).toHaveTextContent(WIDENING.title);
    await userEvent.click(yes);
    await expect(pressIn(canvasElement)).toBeEnabled();
    await userEvent.click(no);
    await expect(yes).not.toBeChecked();
    await expect(pressIn(canvasElement)).toBeEnabled();
    await userEvent.click(no);
    await expect(pressIn(canvasElement)).toBeDisabled();
    await waitFor(() => expect(canvasElement.querySelector('[data-rolling-count="still"]')).not.toBeNull());
    await settled(canvasElement);
  },
};
export const WideningNarrow: Story = narrow(WIDENING_ASKS);

const ANSWERED = 'Keep the closeouts, and drop the transcripts after a week. A run I pinned keeps everything, whatever its age.';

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

/** The api refuses the approval: its words, beside the press, and what was written still in the box. */
export const Refused: Story = {
  args: CARDS_ASKS,
  parameters: { msw: gateHandlers(true) },
  play: async ({ canvasElement }) => {
    const words = gateIn(canvasElement).getByRole('textbox', { name: 'A word for the steps after design' });
    await userEvent.type(words, 'Go.');
    await userEvent.click(pressIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent(REFUSED));
    await expect(words).toHaveValue('Go.');
    await settled(canvasElement);
  },
};
export const RefusedNarrow: Story = { ...Refused, args: { ...CARDS_ASKS, width: 360 } };

/** Opens Send back with a word written first, which it carries over. */
const openBack = async (root: HTMLElement) => {
  const gate = gateIn(root);
  await userEvent.type(gate.getByRole('textbox', { name: 'A word for the steps after design' }), 'Say what a pinned run keeps.');
  await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
  const box = await waitFor(() => gate.getByRole('textbox', { name: 'What to change' }));
  await expect(box).toHaveValue('Say what a pinned run keeps.');
};

/** Send back opened in place: the words carried over, how it tries again, and the press that sends it. */
export const SendingBack: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await openBack(canvasElement);
    await expect(gateIn(canvasElement).getByRole('button', { name: 'Send it back' })).toBeEnabled();
    await settled(canvasElement);
  },
};
export const SendingBackNarrow: Story = { ...SendingBack, args: { ...QUESTIONS_ASKS, width: 360 } };

/** Sent back with no pick touched: it carries the words and no answers. */
export const SentBackUntouched: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await openBack(canvasElement);
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: 'Send it back' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-gate="taken"]')).not.toBeNull());
    await expect(gateSent.retry).toEqual({ mode: 'continue', message: 'Say what a pinned run keeps.' });
    await settled(canvasElement);
  },
};

/** Sent back after one pick changed: it carries every answer. */
export const SentBackAnswered: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await userEvent.click(gateIn(canvasElement).getByRole('radio', { name: /Everything/ }));
    await openBack(canvasElement);
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: 'Send it back' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-gate="taken"]')).not.toBeNull());
    await expect(gateSent.retry).toMatchObject({
      answers: [
        { question: KEEP.title, chose: ['Everything'] },
        { question: TOLD.title, chose: ['The run page', 'The feed'] },
      ],
    });
    await settled(canvasElement);
  },
};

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
