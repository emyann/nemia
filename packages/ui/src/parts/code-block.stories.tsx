import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { CodeBlock } from './code-block.tsx';

/** A block of code: its words at once, its colours once the highlighter has them. */
const meta: Meta<typeof CodeBlock> = {
  title: 'Run/CodeBlock',
  component: CodeBlock,
  args: { code: '{\n  "till": "open",\n  "drawers": 2\n}', language: 'json' },
  render: (args) => (
    <div style={{ width: 360, padding: 16 }}>
      <CodeBlock {...args} />
    </div>
  ),
};
export default meta;

/** Highlighted. */
export const Highlighted: StoryObj<typeof CodeBlock> = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('.shiki')).not.toBeNull());
  },
};

/** Plain text, never highlighted. */
export const Plain: StoryObj<typeof CodeBlock> = {
  args: { code: 'The till is open, and two drawers are counted.', language: 'text' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('.shiki')).toBeNull();
    await expect(canvasElement).toHaveTextContent('The till is open');
  },
};
