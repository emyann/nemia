import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { phone } from '../../stories/phone.ts';
import { Refusal } from './Refusal.tsx';

/** The api's refusal of an ask, in its own words, beside what made it. */
const meta: Meta<typeof Refusal> = {
  title: 'Look/Refusal',
  component: Refusal,
  args: { error: new Error('the step pack is already at work: wait for its try to end') },
};
export default meta;

type Story = StoryObj<typeof Refusal>;

/** With no word of its own for what did not happen: not asked. */
export const NotAsked: Story = {};

/** At 360 px, a long message that holds a path with no space: it wraps inside its box. */
export const LongNarrow: Story = {
  args: {
    not: 'Not approved',
    error: new Error(
      'the file /srv/orders/2026/november/the-corner-shop/deliveries-of-the-week/manifest-as-signed.yaml changed since it was read\nread it again, then approve',
    ),
  },
  beforeEach: phone,
  play: async () => {
    await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  },
};
