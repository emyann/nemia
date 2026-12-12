import type { CSSProperties } from 'react';
import { useRouterState } from '@tanstack/react-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { statsChecksHandlers, statsChecksWeek } from '../../../.storybook/fixtures/stats-checks';
import { statsHandlers, statsOverviewEmpty, statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { statsSearch } from '@/lib/routeLoads';
import { StatsPage } from './StatsPage';

/** The room of a board at 1440 pixels with the rail open. */
const WIDE: CSSProperties = { width: 1136 };

/** The page as its route draws it: the tab, the range and the row read from the address the story's router stands on. */
function Routed({ width }: { width: number }) {
  const search = statsSearch(useRouterState({ select: (state) => state.location.search }));
  return (
    <div className="@container/page" style={{ width }}>
      <StatsPage factory="nemia" tab={search.tab ?? 'overview'} range={search.range ?? 7} row={search.row} />
    </div>
  );
}

/**
 * A factory's Stats page, its reads answered by MSW over typed fixtures: the Overview of a week wide and narrow, a read still out, a read
 * refused, a range that counted nothing, and a tab still being built. The tab and the range are the address's, so a press moves it.
 */
const meta: Meta<typeof StatsPage> = {
  title: 'Pages/StatsPage',
  component: StatsPage,
  args: { factory: 'nemia', tab: 'overview', range: 7, row: undefined },
  tags: ['network'],
  parameters: { at: '/factories/nemia/stats', msw: { handlers: statsHandlers(statsOverviewWeek) } },
};
export default meta;

type Story = StoryObj<typeof StatsPage>;

/** The loaded Overview in `canvas`. */
const loaded = (canvas: HTMLElement) =>
  waitFor(() => expect(canvas.querySelector('[data-stats-overview]:not([data-stats-overview="reading"])')).not.toBeNull(), {
    timeout: 5000,
  });

/**
 * The Overview at 1440 pixels: four cards in a row, the panel beside the column. Its play finds the three actions that are not wired
 * disabled, filters the insights to Speed, and moves the range to a month, which keeps the filter.
 */
export const OverviewWide: Story = {
  render: () => <Routed width={1136} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    await loaded(canvasElement);
    await step('Review access and Allow are placed and not wired', async () => {
      await expect(canvas.getByRole('button', { name: 'Review access' })).toBeDisabled();
      await expect(canvas.getByRole('button', { name: 'Allow cd' })).toBeDisabled();
    });
    await step('Speed keeps the speed rows alone', async () => {
      await userEvent.click(within(canvas.getByLabelText('Insights')).getByText('Speed'));
      const rows = [...canvasElement.querySelectorAll('[data-stats-insight]')];
      await expect(rows.map((row) => row.getAttribute('data-stats-insight'))).toEqual(['speed']);
    });
    await step('Ask Nemia is placed and not wired', async () => {
      await expect(canvas.getByRole('button', { name: 'Ask Nemia' })).toBeDisabled();
    });
    await step('Month moves the range into the address', async () => {
      await userEvent.click(canvas.getByText('Month'));
      await waitFor(() => expect(canvasElement.querySelector('[data-at]')?.getAttribute('data-at')).toContain('range=30'));
      await loaded(canvasElement);
      await expect(canvasElement.querySelectorAll('[data-stats-insight]')).toHaveLength(1);
    });
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

/** See checks leads to the Checks tab, keeping the range, in the address. */
export const SeeChecks: Story = {
  render: () => <Routed width={1136} />,
  parameters: {
    at: '/factories/nemia/stats?range=14',
    msw: { handlers: [...statsChecksHandlers(statsChecksWeek), ...statsHandlers(statsOverviewWeek)] },
  },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('link', { name: 'See checks' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-at]')?.getAttribute('data-at')).toMatch(/tab=checks/));
    await expect(canvasElement.querySelector('[data-at]')?.getAttribute('data-at')).toContain('range=14');
    await waitFor(() => expect(canvasElement.querySelector('[data-stats-checks]:not([data-stats-checks="reading"])')).not.toBeNull());
  },
};

/** The same page in a narrow column (360 px): the cards stack, the panel is under the column, and nothing is cut. */
export const OverviewNarrow: Story = {
  render: () => <Routed width={360} />,
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelector('[data-stats-panel]')).not.toBeNull();
  },
};

/** The first read still out: the shapes of the cards, the strip and the panel. */
export const Reading: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsHandlers('out') } },
};

/** The read refused: the one line every page says, with the api's own words. */
export const ReadFailed: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsHandlers('refused') } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).not.toBeNull(), { timeout: 5000 });
  },
};

/** A range that counted nothing: no figure, no window before, and each section says so. */
export const NothingCounted: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsHandlers(statsOverviewEmpty) } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
  },
};

/** A tab still being built, opened from the address; Overview brings the numbers back. */
export const StepsTab: Story = {
  render: () => <Routed width={WIDE.width as number} />,
  parameters: { at: '/factories/nemia/stats?tab=steps' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector('[data-stats-coming="steps"]')).not.toBeNull());
    await userEvent.click(canvas.getByRole('tab', { name: 'Overview' }));
    await loaded(canvasElement);
  },
};
