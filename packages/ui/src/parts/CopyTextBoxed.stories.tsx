import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CopyText } from './CopyText.tsx';

/** A command of several lines: its first is longer than a phone, one is indented, and its last must stand alone. */
const LINES = [
  "sudo tee /etc/tool.d/profile <<'EOF' && sudo tool-loader --replace /etc/tool.d/profile",
  'profile tool {',
  '  allow,',
  '}',
  'EOF',
].join('\n');

/** What a story draws: the text, how it is boxed, and how wide its room is. */
type Args = { text: string; boxed: 'box' | 'code' | 'line'; width: number };

/** A text a person copies, drawn in its box, by what the box holds and its room: its words as they are copied, all inside the room. */
const meta: Meta<Args> = {
  title: 'Look/CopyTextBoxed',
  args: { text: LINES, boxed: 'box', width: 760 },
  render: ({ text, boxed, width }) => (
    <div data-box style={{ width }}>
      <CopyText text={text} of={boxed === 'code' ? 'code' : 'command'} boxed={boxed} />
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const box = canvasElement.querySelector('[data-box]')!;
    await expect(box.querySelector('code')!.innerText).toBe(args.text);
    if (args.boxed === 'line') await expect(box.querySelector('code')).toHaveAccessibleName('The command');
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

/** A code to read off the screen and type elsewhere: larger, its characters apart. */
export const Code: Story = { args: { text: 'WXYZ-1234', boxed: 'code', width: 328 } };

/** A command on one line that fills its room, the control at its edge. */
export const Line: Story = { args: { text: 'shop open the-corner', boxed: 'line' } };

/** The same longer than a phone: the line scrolls in its box. */
export const LineNarrow: Story = {
  args: { text: 'shop upgrade the-corner --add-on card-payments --to 18.0.0', boxed: 'line', width: 328 },
};
