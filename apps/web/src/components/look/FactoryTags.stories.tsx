import type { Meta, StoryObj } from '@storybook/react-vite';
import { DEFAULT_NAMESPACE } from 'objects';
import { expect } from 'storybook/test';
import { FactoryTags } from './FactoryTags';

/** The factories a row or a card names, a tag each. */
const meta: Meta<typeof FactoryTags> = {
  title: 'Look/FactoryTags',
  component: FactoryTags,
  args: { names: ['the-corner-shop', 'the-mill'] },
};
export default meta;

type Story = StoryObj<typeof FactoryTags>;

/** Inside another link: each a plain text. */
export const Named: Story = {};

/** On their own: each a link to its factory. */
export const Linked: Story = {
  args: { linked: true },
  play: async ({ canvas }) => expect(canvas.getByRole('link', { name: 'Factory the-mill' })).toHaveAttribute('href', '/factories/the-mill'),
};

/** The default factory: muted, and never a link. */
export const Default: Story = {
  args: { names: [DEFAULT_NAMESPACE], linked: true },
  play: async ({ canvas }) => expect(canvas.queryByRole('link')).toBeNull(),
};
