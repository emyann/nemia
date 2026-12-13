import type { Meta, StoryObj } from '@storybook/react-vite';
import { AsksHer } from '../../../.storybook/asksHer';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { statsHandlers, statsOverviewEmpty, statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { StatsFactoryPanel } from './StatsFactoryPanel';

/**
 * The factory beside the Overview: its counts, the weekly limit named by the live quota, the changes of each day and the summary whose
 * Ask Nemia, which puts the factory, the days and a question in her composer.
 */
const meta: Meta<typeof StatsFactoryPanel> = {
  title: 'Pages/StatsFactoryPanel',
  component: StatsFactoryPanel,
  tags: ['network'],
  args: { factory: 'nemia', data: statsOverviewWeek, range: 7, span: { from: '2026-12-05', to: '2026-12-11' } },
  parameters: { msw: { handlers: statsHandlers(statsOverviewWeek) } },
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

type Story = StoryObj<typeof StatsFactoryPanel>;

/** A week with its limit named by the quota's own label. */
export const Week: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-stats-quota]')?.textContent).toContain('weekly'), { timeout: 5000 });
  },
};

/** Ask Nemia is on, and a press asks her about this factory over these two days. */
export const Asks: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Ask Nemia' }));
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-asked]')?.textContent).toBe(
        'In the factory nemia, from 2026-12-05 to 2026-12-11: What changed, and what should I fix first?',
      ),
    );
  },
};

/** The same press in a 360 px column: the button stays whole beside the summary. */
export const AsksNarrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: Asks.play,
};

/** No quota window and no changes. */
export const NoQuota: Story = { args: { data: statsOverviewEmpty } };
