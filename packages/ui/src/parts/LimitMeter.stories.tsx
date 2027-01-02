import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { LimitMark, LimitMeter } from './LimitMeter.tsx';

type Args = { width: number; rows: readonly Pick<ComponentProps<typeof LimitMeter>, 'label' | 'said' | 'value' | 'fill' | 'stands'>[] };

/** The one track and fill under `LimitBar` and `BudgetBar`, a row a state, its limit marked at four fifths. Nothing moves. */
const meta: Meta<Args> = {
  title: 'Look/LimitMeter',
  args: {
    rows: [
      { label: 'Empty', said: '$0 of $20', value: 0, fill: 0, stands: 'within' },
      { label: 'Part full', said: '$10 of $20', value: 10, fill: 400, stands: 'within' },
      { label: 'Full', said: '$20 of $20', value: 20, fill: 800, stands: 'within' },
      { label: 'Past its limit', said: '$25 of $20', value: 25, fill: 1000, stands: 'over' },
    ],
  },
  render: ({ width, rows }) => (
    <div className="box-border flex flex-col gap-4 bg-surface-container-low p-4" style={{ width }}>
      {rows.map((row) => (
        <LimitMeter key={row.label} {...row} limit={20} className="h-3.5">
          <LimitMark of="limit" at={800} className="inset-y-0 w-0.5 bg-on-surface-variant" />
        </LimitMeter>
      ))}
    </div>
  ),
};
export default meta;

/** That each fill ends where its state says against the mark, and only what is past its limit is in the failure hue. */
const holds: StoryObj<Args>['play'] = async ({ canvas }) => {
  const [empty, part, full, past] = canvas.getAllByRole('meter').map((bar) => {
    const [fill, mark] = ['[data-fill]', '[data-mark]'].map((one) => bar.querySelector(one)!);
    const at = mark.getBoundingClientRect();
    return {
      width: fill.getBoundingClientRect().width,
      toMark: fill.getBoundingClientRect().right - (at.left + at.right) / 2,
      ink: getComputedStyle(fill).backgroundColor,
    };
  });
  await expect(empty.width).toBe(0);
  await expect(part.width).toBeGreaterThan(0);
  await expect(part.toMark, 'part full ends before its limit').toBeLessThan(-1);
  await expect(Math.abs(full.toMark), 'full ends at its limit').toBeLessThanOrEqual(1);
  await expect(past.toMark, 'past its limit runs over the mark').toBeGreaterThan(1);
  await expect([part.ink, full.ink]).toEqual([empty.ink, empty.ink]);
  await expect(past.ink).not.toBe(full.ink);
};

/** In a narrow column. */
export const Narrow: StoryObj<Args> = { args: { width: 360 }, play: holds };

/** As wide as a page. */
export const Wide: StoryObj<Args> = { args: { width: 1100 }, play: holds };
