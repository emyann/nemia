import type { Meta, StoryObj } from '@storybook/react-vite';
import { Factory, Package } from 'lucide-react';
import { LinkedTag, PlainTag } from './LinkedTag';

/** A tag that names a definition or a factory: a glyph and a word, linked to its page or as plain text. */
const meta: Meta<typeof PlainTag> = {
  title: 'Look/LinkedTag',
  component: PlainTag,
  args: { glyph: Factory, word: 'the-mill' },
  render: (args) => (
    <div className="flex p-4">
      <PlainTag {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof PlainTag>;

/** Linked and quiet: a hairline. */
export const Linked: Story = {
  render: () => (
    <div className="flex p-4">
      <LinkedTag to="/workflows" glyph={Package} word="Built in" />
    </div>
  ),
};

/** Linked and named: a sage edge on a filled ground. */
export const LinkedNamed: Story = {
  render: () => (
    <div className="flex p-4">
      <LinkedTag to="/factories/$factory" params={{ factory: 'the-mill' }} glyph={Factory} word="the-mill" named />
    </div>
  ),
};

/** Plain text, quiet. */
export const Plain: Story = {};

/** Plain text, named: inside another link. */
export const PlainNamed: Story = { args: { named: true } };
