import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { Declining } from './Declining.tsx';

/** The box a no is written in: with no words yet, and with some. */
const meta: Meta<typeof Declining> = {
  title: 'Run/Declining',
  component: Declining,
  args: { path: 'board/inbox.png', words: '', onWords: fn(), onSay: fn(), onCancel: fn() },
};
export default meta;
type Story = StoryObj<typeof meta>;

/** No words yet: nothing to send. */
export const Empty: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Decline' })).toBeDisabled();
  },
};

/** With words: Decline gives them, and Cancel leaves them. */
export const Written: Story = {
  args: { words: 'The title is cut.' },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Decline' }));
    await expect(args.onSay).toHaveBeenCalledOnce();
    await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
    await expect(args.onCancel).toHaveBeenCalledOnce();
  },
};
