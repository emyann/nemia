import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { statsHandlers, statsOverviewEmpty, statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { StatsFactoryPanel } from './StatsFactoryPanel';

/**
 * The factory beside the Overview: its counts, the weekly limit named by the live quota, the changes of each day and the summary whose
 * Ask Nemia is not wired yet.
 */
const meta: Meta<typeof StatsFactoryPanel> = {
  title: 'Pages/StatsFactoryPanel',
  component: StatsFactoryPanel,
  tags: ['network'],
  args: { factory: 'nemia', data: statsOverviewWeek, range: 7 },
  parameters: { msw: { handlers: statsHandlers(statsOverviewWeek) } },
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsFactoryPanel>;

/** A week with its limit named by the quota's own label. */
export const Week: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-stats-quota]')?.textContent).toContain('weekly'), { timeout: 5000 });
  },
};

/** No quota window and no changes. */
export const NoQuota: Story = { args: { data: statsOverviewEmpty } };
