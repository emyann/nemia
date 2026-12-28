import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Body } from '@/components/ui/ds';
import { Fold } from './Fold';

/** A line that opens to what it holds, which is drawn only while it is open. */
const meta: Meta<typeof Fold> = {
  title: 'Look/Fold',
  component: Fold,
  args: { name: 'crates', title: 'Three crates', children: <Body size="medium">Bread, milk and apples.</Body> },
};
export default meta;

type Story = StoryObj<typeof Fold>;

/** Closed: its title alone, and nothing of what it holds in the page. */
export const Closed: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Three crates' })).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas.queryByText('Bread, milk and apples.')).toBeNull();
  },
};

/** Opened by a press: what it holds is drawn under its title. */
export const Opened: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Three crates' }));
    await waitFor(() => expect(canvas.getByText('Bread, milk and apples.')).toBeVisible());
    await settled(canvasElement);
  },
};
