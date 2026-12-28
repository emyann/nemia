import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { phone } from '../../../.storybook/phone';
import { Body } from '@/components/ui/ds';
import { FrameGrid } from './FrameGrid';

/** The one grid a page's column lays out on, holding a box that fills the span it is given. */
const meta: Meta<typeof FrameGrid> = {
  title: 'Look/FrameGrid',
  component: FrameGrid,
  args: {
    span: 'wide',
    children: (
      <Body size="medium" component="div" className="border border-outline-variant bg-surface-container-low p-4">
        The page
      </Body>
    ),
  },
};
export default meta;

type Story = StoryObj<typeof FrameGrid>;

/** The whole grid. */
export const Wide: Story = {};

/** A page that is read: its measure, centred in the grid. */
export const ReadingMeasure: Story = { args: { span: 'reading' } };

/** At 360 px: the page takes the column between its edges. */
export const Narrow: Story = {
  beforeEach: phone,
  play: async () => {
    await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  },
};
