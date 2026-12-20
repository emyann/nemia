import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { BroughtLine } from './PackageParts';

/** What a package brings, each kind with its glyph and count: the line a template's and an add-on's card both draw. */
const meta: Meta<typeof BroughtLine> = {
  title: 'Store/PackageParts',
  component: BroughtLine,
  args: {
    brought: [
      { kind: 'workflows', count: 1 },
      { kind: 'agents', count: 2 },
      { kind: 'skills', count: 1 },
    ],
  },
};
export default meta;

type Story = StoryObj<typeof BroughtLine>;

/** Three kinds, the count said with its word. */
export const Brings: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-brings="agents"]')).toHaveTextContent('2 agents');
  },
};

/** Nothing brought: its line in the muted ink. */
export const Nothing: Story = { args: { brought: [], none: 'Brings no block of its own' } };
