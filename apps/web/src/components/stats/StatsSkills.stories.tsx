import type { CSSProperties } from 'react';
import { AsksHer } from '../../../.storybook/asksHer';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { statsSkillPlaces, statsSkillsHandlers, statsSkillsNone, statsSkillsWeek } from '../../../.storybook/fixtures/stats-skills';
import { factorySkillsQuery } from '@/lib/api/skills';
import { statsSearch } from '@/lib/routeLoads';
import { statsSpanOf } from '@/lib/stats';
import { StatsSkills } from './StatsSkills';

/** The tab in a column `width` wide, as the page frames it, its row read from the address the story's router stands on. */
function Routed({ width }: { width: number }) {
  const search = statsSearch(useRouterState({ select: (state) => state.location.search }));
  const client = useQueryClient();
  useState(() => {
    const key: readonly unknown[] = factorySkillsQuery('nemia').queryKey;
    client.setQueryDefaults(key, { staleTime: Infinity });
    client.setQueryData(key, statsSkillPlaces);
  });
  const range = search.range ?? 7;
  return (
    <div className="@container/page" style={{ width } satisfies CSSProperties}>
      <StatsSkills factory="nemia" range={range} span={statsSpanOf(Date.parse('2026-12-11'), range)} row={search.row} />
    </div>
  );
}

/**
 * The Skills tab of a factory's Stats page, its read answered by MSW over a typed fixture: a week wide and narrow, with and without a
 * selected row, a row and a name pressed, and a range in which no skill was loaded.
 */
const meta: Meta<typeof StatsSkills> = {
  title: 'Pages/StatsSkills',
  component: StatsSkills,
  args: { factory: 'nemia', range: 7, span: { from: '2026-12-05', to: '2026-12-11' }, row: undefined },
  tags: ['network'],
  parameters: { at: '/factories/nemia/stats?tab=skills&row=implement-a-change', msw: { handlers: statsSkillsHandlers(statsSkillsWeek) } },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsSkills>;

/** Waits for the tab's table, or its none-loaded line, to be drawn. */
const loaded = (canvas: HTMLElement) =>
  waitFor(() => expect(canvas.querySelector('[data-stats-skills]:not([data-stats-skills="reading"])')).not.toBeNull(), { timeout: 5000 });

/** The panel's heading in `canvas`. */
const heading = (canvas: HTMLElement) => canvas.querySelector('[data-stats-skill-panel] h2')?.textContent;

/** A week at 1440 pixels: nine skills loaded, eight never, four rule lines, and implement-a-change selected by the address. */
export const Week: Story = {
  render: () => <Routed width={1136} />,
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-stats-skill]')).toHaveLength(9);
    await expect(canvasElement.querySelectorAll('[data-never-loaded] [data-cut-tag]')).toHaveLength(8);
    await expect(canvasElement.querySelectorAll('[data-skill-rule]')).toHaveLength(4);
    await expect(heading(canvasElement)).toBe('implement-a-change');
    await expect(within(canvasElement).getByRole('button', { name: 'Ask Nemia' })).toBeEnabled();
  },
};

/** The same tab in a narrow column (360 px): the table scrolls in its own box, the panel is under the column, nothing scrolls sideways. */
export const Narrow: Story = {
  render: () => <Routed width={360} />,
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const box = canvasElement.querySelector<HTMLElement>('[data-skills-scroll]');
    const root = canvasElement.querySelector<HTMLElement>('[data-stats-skills]');
    const panel = canvasElement.querySelector<HTMLElement>('[data-stats-skill-panel]');
    await expect(box && box.scrollWidth > box.clientWidth).toBe(true);
    await expect(root && root.scrollWidth <= root.clientWidth).toBe(true);
    await expect(panel && box && panel.getBoundingClientRect().top >= box.getBoundingClientRect().bottom).toBe(true);
  },
};

/** At a month a skill's link to its factory page carries the range; a built-in skill's page has no factory, so its link has none. */
export const LinksKeepRange: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/nemia/stats?tab=skills&range=30' },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const page = within(canvasElement);
    await expect(page.getByRole('link', { name: 'write-a-spec' }).getAttribute('href')).toContain('range=30');
    await expect(page.getByRole('link', { name: 'grilling' }).getAttribute('href')).not.toContain('range=');
  },
};

/** No row in the address: the panel is the first skill's. */
export const FirstRow: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/nemia/stats?tab=skills' },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(heading(canvasElement)).toBe('review-a-change');
  },
};

/** A press on a row writes its skill to the address and the panel follows; a press on a name opens the skill's page. */
export const Choose: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/nemia/stats?tab=skills' },
  play: async ({ canvasElement }) => {
    const at = () => canvasElement.querySelector('[data-at]')?.getAttribute('data-at') ?? '';
    await loaded(canvasElement);
    const look = canvasElement.querySelector('[data-stats-skill="look"]');
    await userEvent.click(within(look as HTMLElement).getAllByRole('gridcell')[1]);
    await waitFor(() => expect(at()).toContain('row=look'));
    await waitFor(() => expect(heading(canvasElement)).toBe('look'));
    await userEvent.click(within(canvasElement).getByRole('link', { name: 'write-a-spec' }));
    await waitFor(() => expect(at()).toContain('/factories/nemia/skills/write-a-spec'));
  },
};

/** A range in which nothing was loaded: its line, and every offered skill never loaded. */
export const NoneLoaded: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/nemia/stats?tab=skills', msw: { handlers: statsSkillsHandlers(statsSkillsNone) } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(within(canvasElement).getByText(/None loaded/)).toBeInTheDocument();
    await expect(canvasElement.querySelectorAll('[data-never-loaded] [data-cut-tag]')).toHaveLength(17);
  },
};
