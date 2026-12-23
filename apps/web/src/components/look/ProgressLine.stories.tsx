import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { ProgressLine } from './ProgressLine';

/** A thin line along the top of a box, in ink, for work under way over what is already shown. */
const meta: Meta<{ at: 'late' | 'now'; width: number }> = {
  title: 'Look/ProgressLine',
  args: { at: 'now', width: 640 },
  render: ({ at, width }) => (
    <div data-box style={{ position: 'relative', width, maxWidth: '100%', background: 'var(--md-sys-color-surface-container-low)' }}>
      <ProgressLine label="Reading page…" at={at} />
      <Body size="medium" className="p-4">
        What was already there.
      </Body>
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-box]')!;
    const line = within(canvasElement).getByRole('progressbar', { name: 'Reading page…' });
    await expect(line.getBoundingClientRect().width, 'as wide as its box').toBe(box.getBoundingClientRect().width);
    await expect(line.getBoundingClientRect().height, 'a line').toBe(2);
    await expect(box.offsetHeight, 'it takes no room').toBe(line.nextElementSibling!.getBoundingClientRect().height);
    await expect(line.classList.contains('reading-late'), 'only a late line is held back').toBe(args.at === 'late');
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Shown at once. */
export const Now: Story = {};

/** Held back a moment, as a page on its way and a read again are: what is over sooner draws nothing. */
export const Late: Story = { args: { at: 'late' } };

/** In a narrow column. */
export const Narrow: Story = { args: { width: 360 } };

/** In a wide one. */
export const Wide: Story = { args: { width: 1200 } };
