import type { Meta, StoryObj } from '@storybook/react-vite';
import { AsksHer } from '../../../.storybook/asksHer';
import { expect, waitFor } from 'storybook/test';
import { statsHandlers, statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { StatsOverview } from './StatsOverview';

/** The week the fixture holds. */
const WEEK = { factory: 'nemia', range: 7, span: { from: '2026-12-05', to: '2026-12-11' }, row: undefined } as const;

/**
 * The Overview tab on its own over a week of a factory: the four number cards, the steps strip, spend, blocked actions, insights and the
 * factory's panel, wide and in a narrow column.
 */
const meta: Meta<typeof StatsOverview> = {
  title: 'Pages/StatsOverview',
  component: StatsOverview,
  tags: ['network'],
  args: WEEK,
  parameters: { msw: { handlers: statsHandlers(statsOverviewWeek) } },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsOverview>;

/** At 1440 pixels the panel stands beside the column and the cards go four to a row. */
export const Week: Story = {
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 1136 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-sparkline]')).toHaveLength(4), { timeout: 5000 });
  },
};

/** In a 360 px column the cards stack one to a row, the strip wraps, and the panel stands under the column. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: Week.play,
};
