import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import type { BuiltinServer } from '@/lib/api/factories';
import { AddServerForm } from './AddServer';

/** The servers of the library the box offers, the last one that runs on this machine. */
const SERVERS: readonly BuiltinServer[] = [
  { name: 'github', type: 'http', url: 'https://api.githubcopilot.com/mcp/' },
  { name: 'linear', type: 'http', url: 'https://mcp.linear.app/mcp' },
  {
    name: 'files',
    type: 'stdio',
    package: { registryType: 'npm', identifier: '@acme/files-server', version: '1.2.3' },
    command: 'files-stdio',
    args: ['--prefix', '', '--output-dir', '${WF_STEP_FILES}'],
    env: { LOG_LEVEL: 'info' },
  },
];

/**
 * The Add box's form, one story a state: nothing chosen yet, a choice made and pressed, a narrow column, a wide one, nothing to offer,
 * and a refusal.
 */
const meta: Meta<typeof AddServerForm> = {
  title: 'Factory/AddServer',
  component: AddServerForm,
  args: { servers: SERVERS, onAdd: fn(), onCancel: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-[640px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof AddServerForm>;

/** Nothing is chosen: no tile is checked, and Add waits. The server that runs here says all it is started with before it is chosen. */
export const Asks: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    for (const radio of page.getAllByRole('radio')) await expect(radio).not.toBeChecked();
    await expect(page.getAllByRole('radio').length).toBe(SERVERS.length);
    await expect(canvasElement.querySelector('[data-add-server-press]')).toBeDisabled();
    const files = canvasElement.querySelector('[data-add-server-choice="files"]');
    for (const part of ['files-stdio · @acme/files-server@1.2.3', '""', '--output-dir', '${WF_STEP_FILES}', 'LOG_LEVEL=info'])
      await expect(files).toHaveTextContent(part);
  },
};

/** A server chosen, Add pressed: the caller is told the server's name. */
export const Chosen: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: /github/ }));
    await expect(canvasElement.querySelector('[data-add-server-press]')).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(args.onAdd).toHaveBeenCalledWith('github');
  },
};

/** A narrow column (360 px): the tiles stack and nothing scrolls sideways. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(within(canvasElement).getByRole('button', { name: 'Cancel' })).toBeVisible();
  },
};

/** A wide window: the form keeps its own width. */
export const Wide: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-server]')).not.toBeNull();
  },
};

/** Every server of the library is in the factory already: the box says so and offers nothing. */
export const Nothing: Story = {
  args: { servers: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-server-none]')).not.toBeNull();
    await expect(within(canvasElement).queryAllByRole('radio').length).toBe(0);
  },
};

/** The api refused the add: its words are shown under the buttons. */
export const Refused: Story = {
  args: { error: new Error('github is held by the factory already.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('github is held by the factory already.')).toBeVisible();
  },
};
