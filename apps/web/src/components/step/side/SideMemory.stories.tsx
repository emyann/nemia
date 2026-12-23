import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { SideMemory } from './SideMemory';
import { ASKED, heldAt } from '../../../../.storybook/fixtures/inUse';

/** The memory of a step in its panel: a bar as long as its limit, a tick at what it asked. */
const meta: Meta<typeof SideMemory> = {
  title: 'Run/StepSide/SideMemory',
  component: SideMemory,
  render: (args) => (
    <div className="bg-background p-4" style={{ width: 420 }}>
      <SideMemory {...args} />
    </div>
  ),
};
export default meta;

/** At work: what its session holds now, and its CPU. */
export const AtWork: StoryObj<typeof SideMemory> = {
  args: { step: heldAt('within') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('3.1Gi of 7.6Gi')).toBeVisible();
    await expect(within(canvasElement).getByText('1.4 cores')).toBeVisible();
  },
};

/** From 90% of its limit: failure's ink, and what happens past it. */
export const NearItsLimit: StoryObj<typeof SideMemory> = {
  args: { step: heldAt('near') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/a program it runs is killed/)).toBeVisible();
  },
};

/** Ended: its peak, and no CPU. */
export const Ended: StoryObj<typeof SideMemory> = {
  args: {
    step: {
      name: 'design',
      filed: { memory: { ...ASKED, peakLimitBytes: 7804 * 2 ** 20, inUsePeakBytes: 958 * 2 ** 20 } } as never,
    },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Peak memory')).toBeVisible();
    await expect(within(canvasElement).queryByText('CPU')).toBeNull();
  },
};
