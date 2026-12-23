import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { Rereading } from './Rereading';

/** Content already shown while it is read again: in its own ink, under a thin line. */
const meta: Meta<{ rereading: boolean; width: number }> = {
  title: 'Look/Rereading',
  args: { rereading: true, width: 560 },
  render: ({ rereading, width }) => (
    <div style={{ width, maxWidth: '100%', background: 'var(--md-sys-color-surface-container-low)' }}>
      <Rereading rereading={rereading} label="Reading path…" className="p-4">
        <Body size="medium">implement works on its second try.</Body>
        <Body size="small" colorRole="on-surface-variant">
          Read a moment ago.
        </Body>
      </Rereading>
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const text = within(canvasElement).getByText('Read a moment ago.');
    await expect(text.closest('[aria-busy="true"]') !== null).toBe(args.rereading);
    await expect(within(canvasElement).queryAllByRole('progressbar', { name: 'Reading path…' })).toHaveLength(args.rereading ? 1 : 0);
    for (let at: HTMLElement | null = text; at && at !== canvasElement; at = at.parentElement)
      await expect(getComputedStyle(at).opacity, 'the old content keeps its ink').toBe('1');
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Read again: the line over it, and its box busy to a screen reader. */
export const ReadAgain: Story = {};

/** At rest: the content alone. */
export const AtRest: Story = { args: { rereading: false } };

/** Read again in a narrow column. */
export const Narrow: Story = { args: { width: 360 } };
