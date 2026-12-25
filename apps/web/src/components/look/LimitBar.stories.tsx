import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { LimitBar } from './LimitBar';

type Args = { width: number; rows: readonly ComponentProps<typeof LimitBar>[] };

/** An amount well within its limit, at it exactly, close to it by its caller's rule, just past it and far past it. */
const ROWS: Args['rows'] = [
  { label: 'Within', value: 12, limit: 20, said: '$12 of $20' },
  { label: 'At its limit', value: 20, limit: 20, said: '$20 of $20' },
  { label: 'Near', value: 19, limit: 20, said: '1.9Gi of 2Gi', near: true },
  { label: 'Over', value: 23, limit: 20, said: '$23 of $20' },
  { label: 'Far over', value: 90, limit: 20, said: '$90 of $20' },
];

/** The one meter of an amount against its limit: the limit's tick always at the same place, so what is past it runs over. Nothing moves. */
const meta: Meta<Args> = {
  title: 'Look/LimitBar',
  args: { rows: ROWS },
  render: ({ width, rows }) => (
    <div data-column className="box-border flex flex-col gap-3 bg-surface-container-low p-4" style={{ width }}>
      {rows.map((row) => (
        <div key={row.label}>
          <Body size="small" component="div" className="flex justify-between gap-3">
            <span>{row.label}</span>
            <span className="font-mono">{row.said}</span>
          </Body>
          <LimitBar {...row} />
        </div>
      ))}
    </div>
  ),
};
export default meta;

/** That each bar is a meter named and said in words, in the failure hue where it is near or past its limit alone, and nothing scrolls. */
const holds: StoryObj<Args>['play'] = async ({ canvas, canvasElement }) => {
  const bars = canvas.getAllByRole('meter');
  await expect(bars.map((bar) => [bar.getAttribute('aria-label'), bar.getAttribute('aria-valuetext')])).toEqual(
    ROWS.map((row) => [row.label, row.said]),
  );
  await expect(bars.map((bar) => bar.dataset.limitBar)).toEqual(['within', 'within', 'near', 'over', 'over']);
  const paint = (bar: HTMLElement) => getComputedStyle(bar.querySelector('[data-fill]')!).backgroundColor;
  const [within, at, near, over, far] = bars.map(paint);
  await expect(at, 'one that reaches its limit is not over').toBe(within);
  await expect(over, 'over is in the failure hue').not.toBe(within);
  await expect([near, far]).toEqual([over, over]);
  const [fill, tick] = ['[data-fill]', '[data-tick]'].map((part) => bars[3].querySelector(part)!.getBoundingClientRect());
  await expect(fill.right, 'what is over runs past the tick').toBeGreaterThan(tick.right);
  const column = canvasElement.querySelector<HTMLElement>('[data-column]')!;
  await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
};

/** In a narrow column. */
export const Narrow: StoryObj<Args> = { args: { width: 360 }, play: holds };

/** As wide as a page. */
export const Wide: StoryObj<Args> = { args: { width: 1100 }, play: holds };
