import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { NotLoaded } from './NotLoaded';

/** What stands in place of a part whose code did not load: that it did not, and the press that loads the page again. */
const meta: Meta<{ width: number }> = {
  title: 'Frame/NotLoaded',
  render: ({ width }) => (
    <div className="bg-surface-container" style={{ width }}>
      <NotLoaded />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const said = within(canvasElement).getByRole('alert');
    await expect(within(said).getByRole('button', { name: 'Reload page' })).toBeVisible();
    await expect(said.scrollWidth).toBeLessThanOrEqual(said.clientWidth);
  },
};
export default meta;

type Story = StoryObj<{ width: number }>;

/** In a dialog's width. */
export const Wide: Story = { args: { width: 640 } };

/** In a phone's column: the words wrap over the press. */
export const Narrow: Story = { args: { width: 280 } };
