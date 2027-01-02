import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Actor } from './Actor.tsx';
import { Decision } from './Decision.tsx';

/** A user's name of the most characters one may have. */
const LONGEST = 'the-long-name-of-a-person-who-decides-for-the-whole-bakery-team';

/** Whose decision an answer was, in words after the name of who gave it. Nothing of it moves. */
const meta: Meta<typeof Decision> = {
  title: 'Look/Decision',
  component: Decision,
  args: { decided: { how: 'own' } },
  render: (args) => (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <Actor actor={{ kind: 'user', user: 'robin' }} />
      <Decision {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof Decision>;

/** Theirs. */
export const Own: Story = {};

/** The word of somebody else, passed on. */
export const Relayed: Story = { args: { decided: { how: 'relayed', of: 'ann' } } };

/** A record that does not say. */
export const NotSaid: Story = { args: { decided: undefined } };

/** The longest name in 150 pixels: cut in its middle, whole on hover, and nothing past its box. */
export const LongestNarrow: Story = {
  args: { decided: { how: 'relayed', of: LONGEST } },
  decorators: [
    (Drawn) => (
      <div data-holder style={{ width: 150 }}>
        <Drawn />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const holder = canvasElement.querySelector('[data-holder]')!;
    await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
    await expect(canvasElement.querySelector('[data-decided]')).toHaveAttribute('title', expect.stringContaining(LONGEST));
  },
};
