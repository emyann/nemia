import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { inChipsOf } from '@/lib/stepChips';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { lineOver, Region, stepAt } from '../../../../.storybook/stepWhole';
import { WholeTake } from './WholeTake';

/** What a story draws: the place the step stands in, and the width of the region. */
type Args = { place: keyof typeof PAGES; width: number };

/** A thing a step takes, drawn as the step that made it handed it on, or as the run was asked. */
const meta: Meta<Args> = {
  title: 'Run/StepTake',
  args: { place: 'closeout', width: 784 },
  parameters: { at: stepAt('design') },
  render: (args) => (
    <Region {...args} draw={({ run, step, part }) => <WholeTake run={run} got={part.got} take={inChipsOf(run, step)[0]} opens={null} />} />
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The thing as the step that made it handed it on, the line over it leading to that step's page on that chip. */
export const TakenThing: Story = {
  play: async ({ canvasElement }) => {
    await expect(lineOver(canvasElement)).toContain('from intake');
    await expect(canvasElement.querySelector('[data-take-from="intake"]')).toHaveAttribute(
      'href',
      expect.stringContaining(`${stepAt('intake')}?chip=`),
    );
  },
};

/** A thing no step of the run made: as the run was asked. */
export const FromTheRun: Story = {
  args: { place: 'gate' },
  play: async ({ canvasElement }) => expect(lineOver(canvasElement)).toContain('from the run'),
};
