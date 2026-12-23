import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { CARDS_ASKS, gateIn, narrow, Placed, pressIn, QUESTIONS_ASKS, saysPress, type GateArgs } from '../../../.storybook/gate';
import { settled } from '../../../.storybook/play';
import { CARDS, gateHandlers, REFUSED, WIDENING } from '../../../.storybook/fixtures/gate';

/** What a gate asks, a story a state, each wide and in a 360 px column. What moves: a fold opens, and a count in the press rolls. */
const meta: Meta<GateArgs> = {
  title: 'Run/Gate',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { place: 'sheet', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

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

/** Two questions, their picks made: the press answers and approves. */
export const Questions: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await saysPress(canvasElement, 'Answer and approve');
    await expect(canvasElement.querySelectorAll('[data-option][data-selected="true"]')).toHaveLength(3);
  },
};

export const QuestionsNarrow: Story = narrow(QUESTIONS_ASKS);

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
    const read = gate.getByRole('button', { name: 'Read the spec' });
    await userEvent.click(read);
    const reader = await waitFor(() => within(document.body).getByRole('dialog'));
    await expect(reader.textContent).toMatch(/A run a person pinned keeps everything/);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(read, 'the reader gives the focus back a frame after it goes').toHaveFocus());
    await settled(canvasElement);
  },
};

export const NothingAskedNarrow: Story = narrow({});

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
