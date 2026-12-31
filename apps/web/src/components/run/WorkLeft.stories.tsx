import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { WorkLeft } from './WorkLeft';

type Args = Parameters<typeof WorkLeft>[0] & { width: number };

/** The line that warns of the files a step left in its work folder, in a column `width` pixels wide. */
const meta: Meta<Args> = {
  title: 'Run/WorkLeft',
  args: { left: { files: 14, size: 2_202_009 }, width: 720 },
  render: ({ left, width }) => (
    <div style={{ width, padding: 16 }} data-place>
      <WorkLeft left={left} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<Args>;

/** Files left, at a wide column: one short line. */
export const Left: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent('14 files left in its work folder · 2.1 MB');
  },
};

/** The run has ended: the line says when the folder goes too, at a wide column. */
export const Going: Story = {
  args: { left: { files: 14, size: 2_202_009, goesAt: '2026-11-18T17:30:00.000Z' } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent('14 files left in its work folder · 2.1 MB · goes 18 Nov 5:30 PM');
  },
};

/** The same at a narrow column: the line wraps and nothing scrolls sideways. */
export const Narrow: Story = {
  args: { left: { files: 1, size: 812 }, width: 200 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent('1 file left in its work folder · 812 B');
    const place = canvasElement.querySelector<HTMLElement>('[data-place]')!;
    await expect(place.scrollWidth).toBeLessThanOrEqual(place.clientWidth);
  },
};

/** When the folder goes, at a phone's column: the line wraps and nothing scrolls sideways. */
export const GoingNarrow: Story = {
  args: { left: { files: 14, size: 2_202_009, goesAt: '2026-11-18T17:30:00.000Z' }, width: 260 },
  play: async ({ canvasElement }) => {
    const place = canvasElement.querySelector<HTMLElement>('[data-place]')!;
    await expect(place).toHaveTextContent('goes 18 Nov 5:30 PM');
    await expect(place.scrollWidth).toBeLessThanOrEqual(place.clientWidth);
  },
};
