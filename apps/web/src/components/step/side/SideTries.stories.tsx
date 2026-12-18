import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { SideTries } from './SideTries';
import { design, implement } from '../../../../.storybook/fixtures/side';

/** A step's tries, newest first, each with its word, time and cost, and a person's answer under the try it answered. */
const meta: Meta<typeof SideTries> = { title: 'Run/StepSide/SideTries', component: SideTries, args: {} };
export default meta;

/** Two tries, the answer to the first under it. */
export const Answered: StoryObj<typeof SideTries> = {
  args: { step: design },
  render: (args) => (
    <div className="bg-background p-4" style={{ width: 420 }}>
      <SideTries {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-try="1"] [data-try-answer]')).not.toBeNull();
  },
};

/** Four tries, the third on the second's session: no cost of its own. */
export const Shared: StoryObj<typeof SideTries> = {
  args: { step: implement },
  render: (args) => (
    <div className="bg-background p-4" style={{ width: 420 }}>
      <SideTries {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-try="3"] [data-try-cost]')).toBeNull();
  },
};
