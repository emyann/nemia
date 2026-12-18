import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { SideCaps } from './SideCaps';
import { design } from '../../../../.storybook/fixtures/side';

/** The caps a step set once a person approved them: each later step, its amount and why. */
const meta: Meta<typeof SideCaps> = { title: 'Run/StepSide/SideCaps', component: SideCaps, args: {} };
export default meta;

/** The caps a design step set: its two steps, one with the reason it gave, under the row of who approved them. */
export const Set: StoryObj<typeof SideCaps> = {
  args: { step: design },
  render: (args) => (
    <div className="bg-background p-4" style={{ width: 420 }}>
      <SideCaps {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-cap]').length).toBe(2);
  },
};
