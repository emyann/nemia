import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { SideTakes } from './SideTakes';
import { design, implement, intake, twoSteps } from '../../../../.storybook/fixtures/side';

/** What a step takes: a chip each, its edge solid, dashed or dotted by where it came from. */
const meta: Meta<typeof SideTakes> = { title: 'Run/StepSide/SideTakes', component: SideTakes, args: {} };
export default meta;

/** A step handed a thing by the step before it: one chip, its edge solid. */
export const Declared: StoryObj<typeof SideTakes> = {
  args: { run: twoSteps(intake, design), step: design },
  render: (args) => (
    <div className="bg-background p-4" style={{ width: 420 }}>
      <SideTakes {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-take-line="declared"]')).not.toBeNull();
  },
};

/** A step handed a thing by the loop as well: a second chip, dashed, with its note. */
export const FromTheLoop: StoryObj<typeof SideTakes> = {
  args: { run: twoSteps(design, implement, true), step: implement },
  render: (args) => (
    <div className="bg-background p-4" style={{ width: 420 }}>
      <SideTakes {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-edge="dashed"]')).not.toBeNull();
  },
};
