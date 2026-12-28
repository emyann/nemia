import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReadRefusal } from '@/lib/api/read';
import { Unread } from './Unread';

/** A side panel's body for a run that is not read yet. */
const meta: Meta<typeof Unread> = {
  title: 'Look/Unread',
  component: Unread,
  args: { id: 'the-morning-round-2e13', error: null },
  render: (args) => (
    <div style={{ width: 420 }}>
      <Unread {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof Unread>;

/** Being read: the shape of what is coming. */
export const BeingRead: Story = {};

/** Its read failed: why. */
export const Failed: Story = { args: { error: new ReadRefusal('the store does not answer', 500) } };
