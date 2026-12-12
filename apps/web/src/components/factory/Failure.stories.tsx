import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Failure } from './Failure';

/** The api's words where a file does not read or a write is refused: monospace, wrapped whole, in the failure hue. */
const meta: Meta<typeof Failure> = {
  title: 'Factory/Failure',
  component: Failure,
  args: { children: 'Not saved: RULES.md line 3 has an unclosed code fence, so the file would not read again.' },
  render: (args) => (
    <div style={{ width: 360 }}>
      <Failure {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A refusal at a narrow width: it wraps and is announced. */
export const Refused: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('alert')).toHaveTextContent('Not saved');
  },
};
