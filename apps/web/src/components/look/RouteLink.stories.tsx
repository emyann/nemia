import type { Meta, StoryObj } from '@storybook/react-vite';
import { Body } from '@/components/ui/ds';
import { RouteLink } from './RouteLink';

/** A link to a route in the ink of the text around it, which brings no underline of its own. */
const meta: Meta<{ className?: string }> = {
  title: 'Look/RouteLink',
  args: { className: undefined },
  render: ({ className }) => (
    <Body size="medium" className="text-failure">
      The order failed:{' '}
      <RouteLink to="/" className={className}>
        read why
      </RouteLink>
    </Body>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** In the ink of its line, with no underline. */
export const Inherits: Story = {};

/** Underlined by its caller's classes. */
export const Underlined: Story = { args: { className: 'underline' } };
