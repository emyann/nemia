import type { Meta, StoryObj } from '@storybook/react-vite';
import { ON_CARD } from 'ui/stories/grounds';
import { FromBadge } from './FromBadge';

/** Where a thing is from, in a word. */
const meta: Meta<typeof FromBadge> = {
  title: 'Look/FromBadge',
  component: FromBadge,
  args: { word: 'this repository' },
  render: (args) => (
    <div style={ON_CARD}>
      <FromBadge {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof FromBadge>;

/** On the quiet ground: a place of the person's own. */
export const Quiet: Story = {};

/** A hairline alone: what Nemia comes with. */
export const Hairline: Story = { args: { word: 'Built in', tone: 'hairline' } };

/** Its word alone, in the ink around it: a factory's own skill. */
export const Bare: Story = { args: { word: "the factory's", tone: 'bare' } };

/** Found nowhere. */
export const Failure: Story = { args: { word: 'not found', tone: 'failure' } };
