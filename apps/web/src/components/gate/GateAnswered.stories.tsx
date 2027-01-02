import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { CARDS_ASKS, gateIn, narrow, Placed, pressIn, QUESTIONS_ASKS, saysPress, type GateArgs } from '../../../.storybook/gate';
import { settled } from 'ui/stories/play';
import { gateHandlers, gateSent } from '../../../.storybook/fixtures/gate';
import { CARDS } from 'ui/stories/asked';
import { KEEP, NO_PICK, TOLD } from 'ui/stories/questions';

/** What a person does at a gate, and what is sent for it. What moves: the count in the press rolls, and Send back opens in place. */
const meta: Meta<GateArgs> = {
  title: 'Run/GateAnswered',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { place: 'sheet', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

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
    await expect(gateSent.approve).toEqual({ decided: { how: 'own' }, declined: [{ node: CARDS[1].node, name: CARDS[1].name }] });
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

/** The picks approved as they stand: the approval carries each of them. */
export const QuestionsSent: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await userEvent.click(pressIn(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-gate="taken"]')).not.toBeNull());
    await expect(gateSent.approve).toEqual({
      decided: { how: 'own' },
      answers: [
        { question: KEEP.title, chose: ['Its closeouts'] },
        { question: TOLD.title, chose: ['The run page', 'The feed'] },
      ],
    });
    await settled(canvasElement);
  },
};

/** Opens Send back with a word written first, which it carries over. */
const openBack = async (root: HTMLElement) => {
  const gate = gateIn(root);
  await userEvent.type(gate.getByRole('textbox', { name: 'A word for the steps after design' }), 'Say what a pinned run keeps.');
  await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
  const box = await waitFor(() => gate.getByRole('textbox', { name: 'What to change' }));
  await expect(box).toHaveValue('Say what a pinned run keeps.');
};

/**
 * Send back opened in place: the words carried over, how it tries again, and the press that sends it.
 * Closed and opened again, it keeps both.
 */
export const SendingBack: Story = {
  args: QUESTIONS_ASKS,
  play: async ({ canvasElement }) => {
    await openBack(canvasElement);
    const gate = gateIn(canvasElement);
    const box = () => gate.queryByRole('textbox', { name: 'What to change' });
    await userEvent.type(box()!, ' And for how long.');
    await userEvent.click(gate.getByRole('radio', { name: 'A new session' }));
    await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(box()).toBeNull());
    await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(box()).toHaveValue('Say what a pinned run keeps. And for how long.'));
    await expect(gate.getByRole('radio', { name: 'A new session' })).toBeChecked();
    await expect(gate.getByRole('button', { name: 'Send it back' })).toBeEnabled();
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
    await expect(gateSent.retry).toEqual({ mode: 'continue', message: 'Say what a pinned run keeps.', decided: { how: 'own' } });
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
      decided: { how: 'own' },
      answers: [
        { question: KEEP.title, chose: ['Everything'] },
        { question: TOLD.title, chose: ['The run page', 'The feed'] },
      ],
    });
    await settled(canvasElement);
  },
};
