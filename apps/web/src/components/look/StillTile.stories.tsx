import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { StillTile } from './StillTile';

/** An option read where nobody can choose it: the tile, never chosen, with no control in it. */
const meta: Meta<typeof StillTile> = {
  title: 'Look/StillTile',
  component: StillTile,
  args: { letter: 'b', title: 'Fix it here', description: 'Disabled tabs turn to 38% at the next release.' },
  render: (args) => (
    <div style={{ width: 420 }}>
      <StillTile {...args} />
    </div>
  ),
};
export default meta;

/** An option, its letter before it. */
export const Plain: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('input, button')).toBeNull();
  },
};

/** The asker's pick. */
export const Recommended: StoryObj<typeof meta> = {
  args: { letter: 'a', recommended: true, title: 'Keep it as it is', description: 'Nothing repaints in this change.' },
};
