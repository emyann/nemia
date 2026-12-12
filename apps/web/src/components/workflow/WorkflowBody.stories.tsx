import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Body } from './WorkflowBody';

const LONG = Array.from({ length: 6 }, (_, i) => `Paragraph ${i + 1} says what the workflow is for, in a sentence.`).join('\n\n');

/** A workflow's body as its page shows it: markdown folded to three lines, with Read more where it is longer. */
const meta: Meta<typeof Body> = {
  title: 'Pages/WorkflowBody',
  component: Body,
  render: (args) => (
    <div className="@container/page" style={{ width: 720 }}>
      <Body {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A body of one line shows whole, with no Read more. */
export const Short: Story = {
  args: { text: 'Each draft is read before it is done.' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button', { name: 'Read more' })).toBeNull();
  },
};

/** A longer body is folded to whole lines, and Read more shows the rest. */
export const Folded: Story = {
  args: { text: LONG },
  play: async ({ canvasElement, userEvent }) => {
    const more = await within(canvasElement).findByRole('button', { name: 'Read more' });
    await userEvent.click(more);
    await expect(within(canvasElement).getByRole('button', { name: 'Show less' })).toBeVisible();
  },
};
