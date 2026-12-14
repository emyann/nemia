import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { LayerRead } from './LayerRead';

/** Read: opens one layer's words in the kit's dialog, scrolling inside its frame. */
const meta: Meta<typeof LayerRead> = {
  title: 'Pages/StepPage/LayerRead',
  component: LayerRead,
  args: { title: "The step's policy", about: 'the step · 8 words', text: 'Read the change against its plan.\n\nSay why.' },
};
export default meta;

type Story = StoryObj<typeof LayerRead>;

/** A press opens the words in a dialog, and Escape closes it. */
export const Closed: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: "Read The step's policy" }));
    const dialog = await within(document.body).findByRole('dialog');
    await expect(dialog.textContent).toContain('Say why.');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
  },
};
