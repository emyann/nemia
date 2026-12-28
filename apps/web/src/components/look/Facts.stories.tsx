import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { phone } from '../../../.storybook/phone';
import { Facts } from './Facts';

/** Labels and their values, a row each. */
const meta: Meta<typeof Facts> = {
  title: 'Look/Facts',
  component: Facts,
  render: (args) => (
    <div>
      <Facts {...args} />
    </div>
  ),
  args: {
    rows: [
      ['shop', 'the-corner'],
      ['opens', '7:00 AM'],
      ['closes', null],
    ],
  },
};
export default meta;

type Story = StoryObj<typeof Facts>;

/** A value that is not set reads as a dash. */
export const Rows: Story = {};

/** At 360 px, a long value with no space: it breaks inside its column. */
export const Narrow: Story = {
  args: {
    rows: [
      ['shop', 'the-corner'],
      ['ledger', '/srv/orders/2026/november/the-corner-shop/deliveries-of-the-week/manifest.yaml'],
    ],
  },
  beforeEach: phone,
  play: async () => {
    await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  },
};
