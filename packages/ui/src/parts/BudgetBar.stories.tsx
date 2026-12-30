import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect } from 'storybook/test';
import { BudgetBar } from './BudgetBar.tsx';

type Args = { width: number; rows: readonly ComponentProps<typeof BudgetBar>[] };

/** A step's cap, spend, median and p90 on one bar, a row each way they can stand. */
const meta: Meta<Args> = {
  title: 'Look/BudgetBar',
  args: {
    width: 720,
    rows: [
      { step: 'apart', cap: 14, spent: 10.66, measured: { median: 7.57, p90: 12.75 } },
      { step: 'close', cap: 14, spent: 0, measured: { median: 9.1, p90: 9.4 } },
      { step: 'low', cap: 14, spent: 0, measured: { median: 0.1, p90: 0.2 } },
      { step: 'p90 past the cap', cap: 2, spent: 1, measured: { median: 6.4, p90: 18 } },
      { step: 'not measured', cap: 8, spent: 3, measured: null },
      { step: 'over', cap: 6.5, spent: 9.2, measured: { median: 4.18, p90: 6.56 } },
    ],
  },
  render: ({ width, rows }) => (
    <ul style={{ width, maxWidth: '100%' }} className="space-y-6">
      {rows.map((row) => (
        <li key={row.step} data-row={row.step}>
          <BudgetBar {...row} />
        </li>
      ))}
    </ul>
  ),
};
export default meta;

type Story = StoryObj<Args>;

const partOf = (row: Element, part: string) => row.querySelector(part)?.getBoundingClientRect();

/** Every amount is on its bar, the two words stay apart and inside it, and only a spend past its cap is in the failure colour. */
export const Marks: Story = {
  play: async ({ canvas, canvasElement }) => {
    for (const row of canvasElement.querySelectorAll('[data-row]')) {
      const bar = row.getBoundingClientRect();
      for (const mark of row.querySelectorAll('[data-mark], [data-fill], [data-median], [data-p90]')) {
        await expect(mark.getBoundingClientRect().left).toBeGreaterThanOrEqual(bar.left - 1);
        await expect(mark.getBoundingClientRect().right).toBeLessThanOrEqual(bar.right + 1);
      }
      const [median, p90] = [partOf(row, '[data-median]'), partOf(row, '[data-p90]')];
      if (median && p90) await expect(median.right).toBeLessThan(p90.left);
    }
    const apart = canvasElement.querySelector('[data-row="apart"]')!;
    const ends = partOf(apart, '[data-median]')!.right - partOf(apart, '[data-mark="median"]')!.right;
    await expect(Math.abs(ends)).toBeLessThanOrEqual(1);
    await expect(canvasElement.querySelectorAll('[data-budget-bar="over"]')).toHaveLength(1);
    await expect(canvasElement.querySelectorAll('.bg-failure')).toHaveLength(1);
    await expect(canvas.getByRole('meter', { name: 'Spent of the budget of apart' })).toHaveAttribute(
      'aria-valuetext',
      '$10.66 spent of $14.00, median $7.57, p90 $12.75',
    );
  },
};

/** The same in a phone's column. */
export const MarksNarrow: Story = { ...Marks, args: { width: 360 } };
