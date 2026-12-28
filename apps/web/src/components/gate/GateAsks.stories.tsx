import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { fits, gateIn, Placed, pressIn, saysPress, type GateArgs } from '../../../.storybook/gate';
import { settled } from 'ui/stories/play';
import { forgetSent, gateHandlers, gateSent, TICK_REFUSED } from '../../../.storybook/fixtures/gate';
import { ASKS, CARDS } from 'ui/stories/asked';

/** The gate of a step that asks more than a yes. What moves: a tick, and the line it brings saying who and when. */
const meta: Meta<GateArgs> = {
  title: 'Run/GateAsks',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { place: 'sheet', width: 720 },
  beforeEach: forgetSent,
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

const SEVERAL = { asks: [ASKS.open, ASKS.never, ASKS.toDo, ASKS.done], changes: CARDS };

/** The tick of the thing still to do. */
const tickIn = (root: HTMLElement) => gateIn(root).getByRole('checkbox', { name: `Done: ${ASKS.toDo.words}` });

/** One wait: a line above the person's word, and a press that says it holds. */
export const WaitOnARun: Story = {
  args: { asks: [ASKS.open] },
  play: async ({ canvasElement }) => {
    await saysPress(canvasElement, 'Approve and hold');
    const order = [...canvasElement.querySelectorAll('[data-gate-section]')].map((s) => s.getAttribute('data-gate-section'));
    await expect(order.slice(-2)).toEqual(['waits', 'word']);
  },
};

/** Two waits, two things to do and two cards: nothing open holds the press, which counts the cards and says it holds. */
export const SeveralWithCards: Story = {
  args: SEVERAL,
  play: async ({ canvasElement }) => {
    await saysPress(canvasElement, 'Approve, file 2 cards and hold');
    await expect(pressIn(canvasElement)).toBeEnabled();
    await expect(canvasElement.querySelector('[data-gate-waits]')).toBeNull();
    await userEvent.click(gateIn(canvasElement).getByRole('checkbox', { name: `File: ${CARDS[1].title}` }));
    await saysPress(canvasElement, 'Approve, file 1 card and hold');
    await userEvent.click(gateIn(canvasElement).getByRole('checkbox', { name: `File: ${CARDS[1].title}` }));
    await saysPress(canvasElement, 'Approve, file 2 cards and hold');
    await settled(canvasElement);
  },
};

/** The same in a 360 px column: each answer drops under its row, the press wraps, and nothing scrolls sideways. */
export const SeveralWithCardsNarrow: Story = {
  args: { ...SEVERAL, width: 360 },
  play: async ({ canvasElement }) => {
    await fits(canvasElement);
  },
};

/** Ticked, a thing to do says who did it and when, sent at once and apart from the approval; ticked again, it is open. */
export const Ticked: Story = {
  args: { asks: [ASKS.toDo] },
  play: async ({ canvasElement }) => {
    const words = gateIn(canvasElement).getByRole('textbox', { name: 'A word for the steps after design' });
    await userEvent.type(words, 'Go.');
    await userEvent.click(tickIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-ask-done]')).toHaveTextContent(/^Done by kim/));
    await expect(tickIn(canvasElement)).toBeChecked();
    await userEvent.click(tickIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-ask-done]')).toBeNull());
    await userEvent.click(tickIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-ask-done]')).toBeVisible());
    const sent = (status: string) => ({ ask: 'protect', body: { status, try: 1, message: '' } });
    await expect(gateSent.ticks).toEqual([sent('True'), sent('Unknown'), sent('True')]);
    await expect(gateSent.approve, 'a tick approves nothing').toBeNull();
    await expect(words).toHaveValue('Go.');
    await settled(canvasElement);
  },
};

/** The api refuses a tick: its words on the row, the box unticked, and the press as it was. */
export const TickRefused: Story = {
  args: { asks: [ASKS.toDo] },
  parameters: { msw: gateHandlers(true) },
  play: async ({ canvasElement }) => {
    await userEvent.click(tickIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-ask] [data-refused]')).toHaveTextContent(TICK_REFUSED));
    await expect(tickIn(canvasElement)).not.toBeChecked();
    await expect(pressIn(canvasElement)).toBeEnabled();
    await settled(canvasElement);
  },
};
