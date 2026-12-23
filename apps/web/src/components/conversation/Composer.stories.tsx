import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Composer } from './Composer';

/** The family's composer: open, off with nowhere to send to, offering the stop, and inviting the person's own words. */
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
