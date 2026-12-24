import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CopyText } from './CopyText';

/** A command of several lines: its first is longer than a phone, one is indented, and its last must stand alone. */
const LINES = [
  "sudo tee /etc/tool.d/profile <<'EOF' && sudo tool-loader --replace /etc/tool.d/profile",
  'profile tool {',
  '  allow,',
  '}',
  'EOF',
].join('\n');

/** What a story draws: the text, in a box as wide as `width`. */
type Args = ComponentProps<typeof CopyText> & { width: number };

/** A command a person copies, by its lines and its room. */
const meta: Meta<Args> = {
  title: 'Store/CopyText',
  args: { text: LINES, label: 'the command', width: 760 },
  render: ({ width, ...args }) => (
    <div data-box style={{ width }}>
      <CopyText {...args} />
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const box = canvasElement.querySelector('[data-box]')!;
    await expect(box.querySelector('code')!.innerText).toBe(args.text);
    const edge = box.getBoundingClientRect().right;
    for (const one of box.querySelectorAll('code, button')) await expect(one.getBoundingClientRect().right).toBeLessThanOrEqual(edge);
  },
};
export default meta;

type Story = StoryObj<Args>;

/** Several lines, each drawn on its own, as they are pasted. */
export const Lines: Story = {};

/** The same at a phone's width: a long line wraps in the box. */
export const LinesNarrow: Story = { args: { width: 328 } };
