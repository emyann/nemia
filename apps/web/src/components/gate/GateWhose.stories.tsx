import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { gateIn, Placed, pressIn, type GateArgs } from '../../../.storybook/gate';
import { settled } from 'ui/stories/play';
import { gateHandlers, gateSent } from '../../../.storybook/fixtures/gate';

/** A gate answered on another's word, at a phone's width: said beside the press, held until they are named, and sent with the answer. */
const meta: Meta<GateArgs> = {
  title: 'Run/GateWhose',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { place: 'sheet', width: 360 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** Opens the field beside the press. */
const open = (root: HTMLElement) => userEvent.click(gateIn(root).getByRole('button', { name: 'For someone else' }));

/** Waits for the gate to say its answer was taken. */
const taken = (root: HTMLElement) => waitFor(() => expect(root.querySelector('[data-gate="taken"]')).not.toBeNull());

/** Opened with nobody named: neither the approval nor Send back's press can be given, and the gate runs past nothing. */
export const Unnamed: Story = {
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    await userEvent.type(gate.getByRole('textbox', { name: 'A word for the steps after design' }), 'Say what is kept.');
    await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
    await open(canvasElement);
    await expect(pressIn(canvasElement)).toBeDisabled();
    await expect(gate.getByRole('button', { name: 'Send it back' })).toBeDisabled();
    await expect(canvasElement.ownerDocument.body.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    await settled(canvasElement);
  },
};

/** Approved on a user's word: Enter in the field sends nothing, and the press sends their name. */
export const Approved: Story = {
  play: async ({ canvasElement }) => {
    gateSent.approve = null;
    await open(canvasElement);
    await userEvent.keyboard('ann{Enter}');
    await expect(gateSent.approve).toBeNull();
    await userEvent.click(pressIn(canvasElement));
    await taken(canvasElement);
    await expect(gateSent.approve).toEqual({ decided: { how: 'relayed', of: 'ann' } });
    await settled(canvasElement);
  },
};

/** Sent back on a user's word. */
export const SentBack: Story = {
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    await userEvent.type(gate.getByRole('textbox', { name: 'A word for the steps after design' }), 'Say what is kept.');
    await open(canvasElement);
    await userEvent.keyboard('ann');
    await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
    await userEvent.click(await waitFor(() => gate.getByRole('button', { name: 'Send it back' })));
    await taken(canvasElement);
    await expect(gateSent.retry).toEqual({ mode: 'continue', message: 'Say what is kept.', decided: { how: 'relayed', of: 'ann' } });
    await settled(canvasElement);
  },
};
