import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { atRest } from '../../../.storybook/play';
import { MarkLegend } from './MarkLegend';

/** The legend of the marks behind an (i): shut, and open wide and at a phone's width, opened by the keyboard. */
const meta: Meta<typeof MarkLegend> = {
  title: 'Look/MarkLegend',
  component: MarkLegend,
  args: {},
  render: () => (
    <div style={{ padding: 16, minHeight: 520 }}>
      <MarkLegend />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof MarkLegend>;

/** Shut: only the (i). */
export const Closed: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'How to read the marks' })).toBeVisible();
  },
};

/** The rows the legend holds, each the mark as the graph draws it and its line, none naming one of our workflows, in `columns` columns. */
const opened = async ({ canvasElement, userEvent }: Parameters<NonNullable<Story['play']>>[0], columns: 'one' | 'several') => {
  const button = within(canvasElement).getByRole('button', { name: 'How to read the marks' });
  button.focus();
  await userEvent.keyboard('{Enter}');
  const legend = await within(document.body).findByRole('dialog', { name: 'How to read the marks' });
  const rows = [...legend.querySelectorAll<HTMLElement>('[data-legend-row]')];
  await expect(rows.map((row) => row.dataset.legendRow)).toEqual([
    'Step',
    'Router',
    'Hand-off',
    'Card',
    'Command',
    'Wait',
    'Join',
    'Gate',
    'Once for each',
    'Loop',
    'Trigger',
    'Schedule',
  ]);
  await expect(legend.querySelector('[data-legend-row="Trigger"] [data-glyph="trigger"]'), "the graph's own bolt").not.toBeNull();
  await expect(legend.querySelector('[data-legend-row="Schedule"] [data-glyph="schedule"]'), "the graph's own clock").not.toBeNull();
  const lefts = new Set(rows.map((row) => Math.round(row.getBoundingClientRect().left)));
  if (columns === 'one') await expect(lefts.size, "one column at a phone's width").toBe(1);
  else await expect(lefts.size, 'rows in columns on a wide page').toBeGreaterThan(1);
  await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  );
  atRest();
};

/** Open on a wide page: rows in columns. */
export const OpenWide: Story = { play: (context) => opened(context, 'several') };

/** Open at 360 px: one column, the whole legend inside the window. */
export const OpenNarrow: Story = {
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: (context) => opened(context, 'one'),
};
