import type { CSSProperties } from 'react';
import { AsksHer } from '../../../.storybook/asksHer';
import { useRouterState } from '@tanstack/react-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { statsChecksEmpty, statsChecksHandlers, statsChecksWeek } from '../../../.storybook/fixtures/stats-checks';
import { statsSearch } from '@/lib/routeLoads';
import { StatsChecks } from './StatsChecks';

/** The room of a board at 1440 pixels with the rail open. */
const WIDE: CSSProperties = { width: 1136 };

/** The tab as the page draws it: the selected row read from the address the story's router stands on, in the page's container. */
function Routed({ width }: { width: number }) {
  const search = statsSearch(useRouterState({ select: (state) => state.location.search }));
  return (
    <div className="@container/page" style={{ ...WIDE, width }}>
      <StatsChecks factory="nemia" range={7} span={{ from: '2026-12-05', to: '2026-12-11' }} row={search.row} />
      <output data-at hidden>
        {useRouterState({ select: (state) => state.location.searchStr })}
      </output>
    </div>
  );
}

/** The Checks tab of a factory's Stats page over a week of checks: the table, the strip of quick checks and the selected check's panel. */
const meta: Meta<typeof StatsChecks> = {
  title: 'Pages/StatsChecks',
  component: StatsChecks,
  tags: ['network'],
  args: { factory: 'nemia', range: 7, span: { from: '2026-12-05', to: '2026-12-11' }, row: undefined },
  parameters: { at: '/factories/nemia/stats?tab=checks', msw: { handlers: statsChecksHandlers(statsChecksWeek) } },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsChecks>;

/** The loaded tab in `canvas`. */
const loaded = (canvas: HTMLElement) =>
  waitFor(() => expect(canvas.querySelector('[data-stats-checks]:not([data-stats-checks="reading"])')).not.toBeNull(), { timeout: 5000 });

/** At 1440 pixels the panel stands beside the table; the first row is selected, and pressing another moves the address and the panel. */
export const Wide: Story = {
  render: () => <Routed width={1136} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    await loaded(canvasElement);
    await step('the first row is selected and named by the panel', async () => {
      await expect(canvasElement.querySelector('[data-stats-check]')?.getAttribute('aria-selected')).toBe('true');
      await expect(canvasElement.querySelector('[data-panel-name]')?.textContent).toBe('ci');
    });
    await step('pressing a row selects it, in the address', async () => {
      await userEvent.click(canvasElement.querySelector('[data-stats-check="build/land/turn"]') as HTMLElement);
      await waitFor(() => expect(canvasElement.querySelector('[data-at]')?.textContent).toContain('row=build%2Fland%2Fturn'));
      await expect(canvasElement.querySelector('[data-panel-name]')?.textContent).toBe('turn');
    });
    await step('Ask Nemia is on', async () => {
      await expect(canvas.getByRole('button', { name: 'Ask Nemia' })).toBeEnabled();
    });
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

/** In a 360 px column the table scrolls inside its box, the panel stands under it, and the page does not scroll sideways. */
export const Narrow: Story = {
  render: () => <Routed width={360} />,
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const box = canvasElement.querySelector('[data-table-box]') as HTMLElement;
    await expect(box.scrollWidth).toBeGreaterThan(box.clientWidth);
    const table = canvasElement.querySelector('[data-stats-check]') as HTMLElement;
    const panel = canvasElement.querySelector('[data-stats-panel]') as HTMLElement;
    await expect(panel.getBoundingClientRect().top).toBeGreaterThan(table.getBoundingClientRect().bottom);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  },
};

/** The address names a row: the step's all-checks row is selected. */
export const FromAddress: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/nemia/stats?tab=checks&row=build/land' },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelector('[data-stats-check="build/land"]')?.getAttribute('aria-selected')).toBe('true');
    await expect(canvasElement.querySelector('[data-panel-name]')?.textContent).toBe('all checks');
  },
};

/** A range that counted nothing: one line, no table, no strip and no panel. */
export const NothingCounted: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsChecksHandlers(statsChecksEmpty) } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelector('[data-table-box]')).toBeNull();
    await expect(canvasElement.querySelector('[data-stats-quick]')).toBeNull();
  },
};

/** The first read still out: the shapes of the table and the panel. */
export const Reading: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsChecksHandlers('out') } },
};

/** The read refused: the trouble, with what to do. */
export const ReadFailed: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsChecksHandlers('refused') } },
};
