import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body } from 'ui/ds';
import { inHours } from '../../../.storybook/gateRole';
import { HoldEnd } from './HoldEnd';

/** When a hold of a role ends, beside whoever holds it. */
const meta: Meta<typeof HoldEnd> = {
  title: 'Factory/HoldEnd',
  component: HoldEnd,
  render: ({ at }) => (
    <Body size="small" component="span">
      kim <HoldEnd at={at} />
    </Body>
  ),
};
export default meta;

type Story = StoryObj<typeof HoldEnd>;

/** Its end ahead. */
export const Ahead: Story = {
  args: { at: inHours(2) },
  play: ({ canvasElement }) => expect(canvasElement).toHaveTextContent('kim until'),
};

/** Its end passed. */
export const Ended: Story = {
  args: { at: inHours(-1) },
  play: ({ canvasElement }) => expect(canvasElement).toHaveTextContent('kim ended'),
};
