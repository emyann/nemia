import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body } from '../ds/index.ts';
import { phone } from '../../stories/phone.ts';
import { FailureBox } from './FailureBox.tsx';

/** The one box a failure is said in: what failed, why in the words of what refused it, and what stands under both. */
const meta: Meta<typeof FailureBox> = {
  title: 'Look/FailureBox',
  component: FailureBox,
  args: { title: 'Unreadable, so no step can use it:', said: 'line 3: the key tools is no list' },
};
export default meta;

type Story = StoryObj<typeof FailureBox>;

/** What failed, over why. */
export const TitleAndWords: Story = {};

/** Closer, inside a form's panel. */
export const Tight: Story = { args: { tight: true } };

/** A line of its own alone, in the box's ink. */
export const OwnLine: Story = {
  args: { title: undefined, said: undefined, children: <Body size="medium">Let go of: attach it again.</Body> },
};

/** At 360 px, words that hold a path with no space: they wrap inside the box. */
export const LongNarrow: Story = {
  args: {
    said: '/srv/orders/2026/november/the-corner-shop/deliveries-of-the-week/manifest-as-signed.yaml does not read\nline 3: the key tools is no list',
  },
  beforeEach: phone,
  play: async () => {
    await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  },
};
