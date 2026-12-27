import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { AgentFile } from './AgentFile';
import { keyForm, reviewer } from '../../../.storybook/fixtures/reviewer';

/** An agent's file in the board's reader, in the column its page gives it. */
const meta: Meta<typeof AgentFile> = {
  title: 'Store/AgentFile',
  component: AgentFile,
  args: { agent: reviewer, keyForm },
  render: (args) => (
    <div style={{ width: 640 }}>
      <AgentFile {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof AgentFile>;

/** At 360 px: each key stands over its value, and nothing scrolls sideways. */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ width: 360 }}>
      <AgentFile {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('region', { name: 'Instructions' })).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** A file that says nothing after its keys: no Instructions heading. */
export const KeysAlone: Story = {
  args: { agent: { ...reviewer, body: '' } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('region', { name: 'Instructions' })).toBeNull();
  },
};
