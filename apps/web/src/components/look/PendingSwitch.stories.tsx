import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { PendingSwitch } from './PendingSwitch';
import { ON_CARD, ROW } from './stories.fixture';

/** The kit's switch whose change may be still out: it draws the look's wait after its label and takes no other change. */
const meta: Meta<typeof PendingSwitch> = {
  title: 'Look/PendingSwitch',
  component: PendingSwitch,
  args: { pending: true, onChange: fn() },
};
export default meta;

type Story = StoryObj<typeof PendingSwitch>;

/** Still out, on and off, beside one at rest: neither is drawn disabled. A click and Space change nothing, and the focus stays. */
export const RefusesASecondChange: Story = {
  render: (args) => (
    <div style={{ ...ON_CARD, ...ROW, display: 'flex' }}>
      <PendingSwitch {...args} isSelected>
        Read
      </PendingSwitch>
      <PendingSwitch {...args} isSelected={false}>
        Write
      </PendingSwitch>
      <PendingSwitch {...args} isSelected={false} pending={false}>
        At rest
      </PendingSwitch>
    </div>
  ),
  play: async ({ args, canvasElement, userEvent }) => {
    const read = within(canvasElement).getByRole('switch', { name: 'Read' });
    await userEvent.tab();
    await expect(read).toHaveFocus();
    await userEvent.keyboard(' ');
    await userEvent.click(read.closest('label')!);
    await expect(args.onChange).not.toHaveBeenCalled();
    await expect(read).toBeChecked();
    await expect(read).toBeEnabled();
    await expect(read).toHaveFocus();
    await expect(canvasElement.querySelectorAll('[data-pending]')).toHaveLength(2);
    atRest();
  },
};

/** As a settings row in a narrow column, with a line under its label: the wait stands beside the label, and nothing is cut. */
export const NarrowRow: Story = {
  render: (args) => (
    <div style={{ ...ON_CARD, width: 280 }}>
      <PendingSwitch {...args} isSelected labelPosition="start" supportingText="Every turn of every session loads it, asked for or not.">
        Load every turn
      </PendingSwitch>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[style*="width"]')!;
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  },
};
