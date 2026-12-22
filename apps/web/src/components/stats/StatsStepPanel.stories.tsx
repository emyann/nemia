import type { Meta, StoryObj } from '@storybook/react-vite';
import { AsksHer } from '../../../.storybook/asksHer';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { statsStepsWeek } from '../../../.storybook/fixtures/statsSteps';
import { StatsStepPanel } from './StatsStepPanel';

/** The selected step's panel of the Stats page's Steps tab: a step with checks, blocked calls and memory, and one with none of them. */
const meta: Meta<typeof StatsStepPanel> = {
  title: 'Pages/StatsStepPanel',
  component: StatsStepPanel,
  args: { factory: 'nemia', range: 7, span: { from: '2026-12-05', to: '2026-12-11' }, row: statsStepsWeek.steps[2] },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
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
    await expect(within(canvasElement).getByText('In use, peak')).toBeVisible();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Ask Nemia' }));
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-asked]')?.textContent).toContain('In the factory nemia, from 2026-12-05 to 2026-12-11: '),
    );
  },
};

/** A step with no check, no blocked call and no session memory: each section says so. */
export const Bare: Story = {
  args: { row: { ...statsStepsWeek.steps[5], denials: [], memory: null } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('No checks')).toBeVisible();
    await expect(within(canvasElement).getByText('Nothing blocked this week.')).toBeVisible();
    await expect(within(canvasElement).getByText('No sessions')).toBeVisible();
  },
};
