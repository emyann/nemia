import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { FrameGrid } from './FrameGrid';

/**
 * The frame's grid, in the page's column as the frame draws it: the area is fluid between its edges up to `--frame-max` and
 * centred past it, and the reading span centres its measure in it.
 */
const meta: Meta<typeof FrameGrid> = { title: 'Frame/FrameGrid', component: FrameGrid };
export default meta;

/**
 * A page column `width` wide holding `children`, as the frame's main does, with `style` on it (a story reaches the maximum
 * by lowering `--frame-max`: a story's picture is 1200 wide and clips a column wider than the real maximum, which e2e page
 * 207 holds at 2560).
 */
const column = (children: React.ReactNode, width = 1600, style: React.CSSProperties = {}) => (
  <div className="@container/page" style={{ width, ...style }}>
    {children}
  </div>
);

const box = (root: HTMLElement, selector: string) => root.querySelector(selector)!.getBoundingClientRect();

const TEXT =
  'A line of the page, long enough to take all the room the span gives it, and then wrap onto the next line of the page. '.repeat(8);

/** The wide span takes the grid's whole width between its edges. */
export const Wide: StoryObj<typeof FrameGrid> = {
  args: { span: 'wide', children: TEXT },
  render: (args) => column(<FrameGrid {...args} />),
  play: async ({ canvasElement }) => {
    const span = canvasElement.querySelector('[data-frame-span="wide"]')!.getBoundingClientRect();
    await expect(span.width).toBeGreaterThan(1500);
  },
};

/** The reading span centres its measure, at most 48rem, in the grid. */
export const Reading: StoryObj<typeof FrameGrid> = {
  args: { span: 'reading', children: TEXT },
  render: (args) => column(<FrameGrid {...args} />, 1152),
  play: async ({ canvasElement }) => {
    const span = box(canvasElement, '[data-frame-span="reading"]');
    const grid = box(canvasElement, '[data-frame-grid]');
    await expect(span.width).toBeLessThanOrEqual(768);
    await expect(Math.abs(span.left - grid.left - (grid.right - span.right))).toBeLessThanOrEqual(1);
  },
};

/** Below the maximum the area is fluid: the column less the edges, 24 px each side. */
export const Narrow: StoryObj<typeof FrameGrid> = {
  args: { span: 'wide', children: TEXT },
  render: (args) => column(<FrameGrid {...args} />, 600),
  play: async ({ canvasElement }) => {
    const grid = box(canvasElement, '[data-frame-grid]');
    const col = canvasElement.querySelector('.\\@container\\/page')!.getBoundingClientRect();
    await expect(Math.abs(grid.width - (col.width - 48))).toBeLessThanOrEqual(1);
    await expect(box(canvasElement, '[data-frame-span]').right).toBeLessThanOrEqual(col.right);
  },
};

/** At the maximum the area and the edges meet: 24 px on each side, no gap and no overflow. */
export const AtMax: StoryObj<typeof FrameGrid> = {
  args: { span: 'wide', children: TEXT },
  render: (args) => column(<FrameGrid {...args} />, 1000, { '--frame-max': '952px' } as React.CSSProperties),
  play: async ({ canvasElement }) => {
    const grid = box(canvasElement, '[data-frame-grid]');
    const col = canvasElement.querySelector('.\\@container\\/page')!.getBoundingClientRect();
    await expect(Math.abs(grid.width - 952)).toBeLessThanOrEqual(1);
    await expect(Math.abs(grid.left - col.left - 24)).toBeLessThanOrEqual(1);
    await expect(Math.abs(col.right - grid.right - 24)).toBeLessThanOrEqual(1);
  },
};

/** Past the maximum the area stops growing and is centred: equal margins on each side. */
export const PastMax: StoryObj<typeof FrameGrid> = {
  args: { span: 'wide', children: TEXT },
  render: (args) => column(<FrameGrid {...args} />, 1152, { '--frame-max': '40rem' } as React.CSSProperties),
  play: async ({ canvasElement }) => {
    const grid = box(canvasElement, '[data-frame-grid]');
    const col = canvasElement.querySelector('.\\@container\\/page')!.getBoundingClientRect();
    await expect(Math.abs(grid.width - 640)).toBeLessThanOrEqual(1);
    await expect(Math.abs(grid.left - col.left - (col.right - grid.right))).toBeLessThanOrEqual(1);
  },
};
