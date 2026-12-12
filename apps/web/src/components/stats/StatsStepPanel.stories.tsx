import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { statsStepsWeek } from '../../../.storybook/fixtures/statsSteps';
import { StatsStepPanel } from './StatsStepPanel';

/** The selected step's panel of the Stats page's Steps tab: a step with checks, blocked calls and memory, and one with none of them. */
const meta: Meta<typeof StatsStepPanel> = {
  title: 'Pages/StatsStepPanel',
  component: StatsStepPanel,
  args: { range: 7, row: statsStepsWeek.steps[2] },
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsStepPanel>;

/** A step run by two workflows: each check names its workflow, the calls refused most are listed, and memory is over what it asks. */
export const WithChecks: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('41 times, 26 runs')).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: 'Ask Nemia' })).toBeDisabled();
  },
};

/** A step with no check, no blocked call and no session memory: each section says so. */
export const Bare: Story = {
  args: { row: { ...statsStepsWeek.steps[5], denials: [], memory: null } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('This step runs no check.')).toBeVisible();
    await expect(within(canvasElement).getByText('Nothing was blocked this week.')).toBeVisible();
    await expect(within(canvasElement).getByText('No try ran a session of its own.')).toBeVisible();
  },
};
