import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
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

/** The rows the legend holds, each the mark as the graph draws it and its line, none naming one of our workflows. */
const OPENED: Story['play'] = async ({ canvasElement, userEvent }) => {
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
    'Gate',
    'Once for each',
    'Loop',
    'Trigger',
    'Schedule',
  ]);
  await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  );
  atRest();
};

/** Open on a wide page: rows in columns. */
export const OpenWide: Story = { play: OPENED };

/** Open at 360 px: one column, the whole legend inside the window. */
export const OpenNarrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360, overflow: 'hidden' }}>
        <Story />
      </div>
    ),
  ],
  play: OPENED,
};
