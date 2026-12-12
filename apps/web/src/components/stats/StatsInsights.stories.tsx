import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { StatsInsights } from './StatsInsights';

/**
 * What is worth a look, with its filter: each finding with its kind on a tag and its action, See runs and See checks links and the two
 * that are not wired yet disabled.
 */
const meta: Meta<typeof StatsInsights> = {
  title: 'Pages/StatsInsights',
  component: StatsInsights,
  args: { insights: statsOverviewWeek.insights, factory: 'nemia', range: 7 },
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 760 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsInsights>;

/** Every insight, and Access keeps the two of that kind. */
export const All: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-stats-insight]')).toHaveLength(4);
    await userEvent.click(within(within(canvasElement).getByLabelText('Insights')).getByText('Access'));
    await expect(canvasElement.querySelectorAll('[data-stats-insight="access"]')).toHaveLength(2);
    await expect(canvasElement.querySelectorAll('[data-stats-insight]')).toHaveLength(2);
  },
};

/** Nothing stands out. */
export const None: Story = { args: { insights: [] } };
