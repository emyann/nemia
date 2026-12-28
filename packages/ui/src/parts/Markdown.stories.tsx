import type { Meta, StoryObj } from '@storybook/react-vite';
import { Markdown } from './Markdown.tsx';

/** A text read as markdown, as a closeout's prose and a view's `Prose` part draw it. */
const meta: Meta<{ text: string }> = {
  title: 'Run/Markdown',
  args: {
    text: 'Specced a choice for **each item** at a gate.\n\n- The board, the CLI and the MCP port offer it alike.\n- A decline names an item the gate lists, `payload.declined`.\n\nSee `former/` for the shape of before.',
  },
  render: ({ text }) => <Markdown>{text}</Markdown>,
};
export default meta;

/** A paragraph, a list and code, in the board's faces. */
export const Text: StoryObj<{ text: string }> = {};
