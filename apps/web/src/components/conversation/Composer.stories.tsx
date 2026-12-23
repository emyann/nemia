import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Composer } from './Composer';

/** The family's composer: open, off with nowhere to send to, offering the stop, inviting the person's own words, and holding a send. */
const meta: Meta = { title: 'Run/Composer' };
export default meta;

/** Where the composer stands in its story: a panel's width, on the card's ground. */
const PANEL = { width: 460, padding: 16, background: 'var(--md-sys-color-surface-container-low)' };

/** What every story of it hands over, its caller's vocabulary. */
const SAID = { marks: 'chat', label: 'Message to Nemia', sendLabel: 'Send', onSend: () => {} };

/** Open, inviting what a person may say. */
export const Open: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <Composer {...SAID} placeholder="Ask what waits on you, or tell me what to start" off={false} />
    </div>
  ),
};

/** Off: this browser keeps a message the api would not take, so there is nowhere for the next to go. */
export const Off: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <Composer {...SAID} placeholder="The board cannot reach her" off />
    </div>
  ),
};

/** Offering the stop, which ends the turn and leaves the session open. */
export const Stopping: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <Composer {...SAID} placeholder="She is answering" off={false} stop={{ label: 'Stop her answer', press: () => {} }} />
    </div>
  ),
};

/** Inviting the person's own words while one question waits on them. */
export const Answering: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <Composer {...SAID} placeholder="Answer her, or say something else" off={false} />
    </div>
  ),
};

/** The stop's press, heard. */
const PRESSED = fn();

/** The stop's write is out: the button shows the pending mark and takes no press. */
export const StopPending: StoryObj<typeof Composer> = {
  args: {
    ...SAID,
    placeholder: 'She is answering',
    off: false,
    stop: { label: 'Stop her answer', press: PRESSED, pending: true },
  },
  play: async ({ canvasElement, userEvent }) => {
    const stop = canvasElement.querySelector<HTMLButtonElement>('[data-chat-button="stop"]')!;
    await expect(stop).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(stop);
    await expect(PRESSED).not.toHaveBeenCalled();
    await settled(canvasElement);
    await expect(stop.querySelector('[data-pending]')).not.toBeNull();
  },
  render: (args) => (
    <div style={PANEL}>
      <Composer {...args} />
    </div>
  ),
};

/** The send of `Held`: what it was handed, and what settles the promise it answered. */
const SENDING = { said: [] as string[], settle: { taken: () => {}, refused: () => {} } };

/**
 * A send whose answer is a promise: while it is out the field holds the words, read only, and its button waits and takes no second
 * press; refused, the words stay to be sent again; taken, the field is empty.
 */
export const Held: StoryObj<typeof Composer> = {
  args: {
    ...SAID,
    placeholder: 'Say something to the step',
    off: false,
    onSend: (text) => {
      SENDING.said.push(text);
      return new Promise<void>((taken, refused) => {
        SENDING.settle = { taken, refused: () => refused(new Error('refused')) };
      });
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    SENDING.said = [];
    const field = canvasElement.querySelector<HTMLTextAreaElement>('textarea')!;
    const send = canvasElement.querySelector<HTMLButtonElement>('[data-chat-button="send"]')!;
    await userEvent.type(field, 'Leave the kit alone{Enter}');
    await waitFor(() => expect(field).toHaveAttribute('readonly'));
    await expect(field).toHaveValue('Leave the kit alone');
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Enter}');
    await expect(SENDING.said).toEqual(['Leave the kit alone']);
    SENDING.settle.refused();
    await waitFor(() => expect(field).not.toHaveAttribute('readonly'));
    await expect(field).toHaveValue('Leave the kit alone');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(field).toHaveAttribute('readonly'));
    SENDING.settle.taken();
    await waitFor(() => expect(field).toHaveValue(''));
    await settled(canvasElement);
  },
  render: (args) => (
    <div style={PANEL}>
      <Composer {...args} />
    </div>
  ),
};

/** The send still out, as it is drawn: the words in the field and the button waiting. It is taken once the story ends. */
export const SendPending: StoryObj<typeof Composer> = {
  ...Held,
  args: { ...Held.args },
  beforeEach: () => () => SENDING.settle.taken(),
  play: async ({ canvasElement, userEvent }) => {
    const field = canvasElement.querySelector<HTMLTextAreaElement>('textarea')!;
    await userEvent.type(field, 'Leave the kit alone{Enter}');
    await waitFor(() => expect(canvasElement.querySelector('[data-chat-button="send"] [data-pending]')).not.toBeNull());
    await settled(canvasElement);
  },
};
