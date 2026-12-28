import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { PendingLine } from './PendingLine';
import { ON_CARD } from 'ui/stories/grounds';

/** The wait's glyph with its words, for a read whose answer is a line, or that takes a harness or git. */
const meta: Meta<{ words: string; at: 'late' | 'now'; width: number }> = {
  title: 'Look/PendingLine',
  args: { words: 'Reading servers…', at: 'now', width: 420 },
  render: ({ words, at, width }) => (
    <div style={{ ...ON_CARD, width, maxWidth: '100%' }}>
      <PendingLine at={at}>{words}</PendingLine>
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const said = within(canvasElement).getByRole('status');
    await expect(said).toHaveTextContent(args.words);
    await expect(said.querySelectorAll('[data-pending]')).toHaveLength(1);
    await expect(said.scrollWidth, 'its words wrap inside it').toBeLessThanOrEqual(said.clientWidth);
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Shown at once, for what a press asked. */
export const AtOnce: Story = {};

/** Held back a moment, for a read: one that answers sooner draws nothing. */
export const HeldBack: Story = {
  args: { at: 'late' },
  play: async (context) => {
    await meta.play?.(context);
    await expect(within(context.canvasElement).getByRole('status')).toHaveClass('reading-late');
  },
};

/** Words too long for a narrow column wrap beside the glyph. */
export const Narrow: Story = {
  args: { words: 'Reading what the change adds to and takes from every workflow of the factory…', width: 240 },
};
