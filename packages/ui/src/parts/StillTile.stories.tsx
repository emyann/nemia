import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { StillTile } from './StillTile.tsx';

/** An option read where nobody can choose it: the tile with no control in it. */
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

/** The asker's pick, said by its note. */
export const Recommended: StoryObj<typeof meta> = {
  args: { letter: 'a', note: 'Its pick', title: 'Keep it as it is', description: 'Nothing repaints in this change.' },
};

/** The option chosen: framed as a tile is once pressed, and said in its note. */
export const Chosen: StoryObj<typeof meta> = {
  args: {
    letter: 'a',
    note: 'Its pick · chosen',
    chosen: true,
    title: 'Keep it as it is',
    description: 'Nothing repaints in this change.',
  },
};

/** One of several chosen: a check in its letter's place. */
export const ChosenAmongSeveral: StoryObj<typeof meta> = {
  args: { letter: 'a', note: 'chosen', chosen: true, checks: true, title: 'The board', description: 'Drawn on the run’s page.' },
};
