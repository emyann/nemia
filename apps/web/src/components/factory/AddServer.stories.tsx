import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import type { BuiltinServer } from '@/lib/api/factories';
import { AddServerForm, UpdateServerForm } from './AddServer';
import { floating } from '../../../.storybook/floating';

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
 * and a refusal; then the box as an update, wide and narrow.
 */
const meta: Meta<typeof AddServerForm> = {
  title: 'Factory/AddServer',
  component: AddServerForm,
  args: { servers: SERVERS, onAdd: fn(), onCancel: fn() },
  decorators: [
    floating,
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
    await expect(page.getByRole('button', { name: 'Add' })).toBeDisabled();
    const files = canvasElement.querySelector('[data-add-server-choice="files"]');
    for (const part of ['files-stdio · @acme/files-server@1.2.3', '""', '--output-dir', '${WF_STEP_FILES}', 'LOG_LEVEL=info'])
      await expect(files).toHaveTextContent(part);
  },
};

/** A server chosen, Add pressed: the caller is handed the server its tile drew. */
export const Chosen: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: /github/ }));
    await expect(page.getByRole('button', { name: 'Add' })).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(args.onAdd).toHaveBeenCalledWith(SERVERS[0]);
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

/** The api refused the add: its words are shown above the buttons. */
export const Refused: Story = {
  args: { error: new Error('github is held by the factory already.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('github is held by the factory already.')).toBeVisible();
  },
};

/** The server the box updates to, and the factory's copy of it: another version, an argument changed, one taken out, another log level. */
const FILES = SERVERS[2];
const COPY: BuiltinServer = {
  ...FILES,
  package: { registryType: 'npm', identifier: '@acme/files-server', version: '1.1.0' },
  args: ['--read-only', '--prefix', '', '--output-dir', '/srv/shared/documents/a-folder-with-quite-a-long-name/files'],
  env: { LOG_LEVEL: 'warn' },
};

/** The box as an update, in a column of `width`, telling `onAdd` what its Update sends. */
const updating = (width: number) =>
  ({
    render: ({ onAdd, onCancel }) => (
      <div style={{ width, maxWidth: '100%' }}>
        <UpdateServerForm server={FILES} was={COPY} onUpdate={onAdd} onCancel={onCancel} />
      </div>
    ),
    play: async ({ canvasElement, args }) => {
      const page = within(canvasElement);
      const [now, next] = [page.getByRole('region', { name: 'Now' }), page.getByRole('region', { name: 'Update to' })];
      const marked = (side: HTMLElement, as: 'del' | 'ins') => [...side.querySelectorAll(as)].map((one) => one.textContent?.trim());
      await expect(marked(now, 'del')).toEqual(['files-stdio · @acme/files-server@1.1.0', '--read-only', COPY.args![4], 'LOG_LEVEL=warn']);
      await expect(marked(next, 'ins')).toEqual(['files-stdio · @acme/files-server@1.2.3', '${WF_STEP_FILES}', 'LOG_LEVEL=info']);
      await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
      await userEvent.click(page.getByRole('button', { name: 'Update' }));
      await expect(args.onAdd).toHaveBeenCalledWith(FILES);
    },
  }) satisfies Story;

/** An update with a changed argument: what runs now, then what would, each line only one of them has marked, and the server sent. */
export const Update: Story = updating(640);

/** The same at 360 px: long texts break and nothing scrolls sideways. */
export const UpdateNarrow: Story = updating(328);

/** The arguments in another order, one repeated: what moved and the repeat are marked, since order and count change what is started. */
export const UpdateReordered: Story = {
  render: ({ onAdd, onCancel }) => (
    <div style={{ width: 640, maxWidth: '100%' }}>
      <UpdateServerForm
        server={{ ...FILES, args: ['--allow', '/b', '--deny', '/a', '--quiet'] }}
        was={{ ...FILES, args: ['--allow', '/a', '--deny', '/b', '--quiet', '--quiet'] }}
        onUpdate={onAdd}
        onCancel={onCancel}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const marked = (side: string, as: 'del' | 'ins') =>
      [...page.getByRole('region', { name: side }).querySelectorAll(as)].map((one) => one.textContent?.trim());
    await expect(marked('Now', 'del')).toEqual(expect.arrayContaining(['/a', '--quiet']));
    await expect(marked('Update to', 'ins')).toEqual(expect.arrayContaining(['/b']));
    await expect(marked('Now', 'del')).not.toContain('--allow');
  },
};

/** The factory runs none of it yet, as where its add was a link: Now says so, over all that would run, at 360 px. */
export const UpdateNoCopy: Story = {
  render: ({ onAdd, onCancel }) => (
    <div style={{ width: 328, maxWidth: '100%' }}>
      <UpdateServerForm server={FILES} onUpdate={onAdd} onCancel={onCancel} />
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('region', { name: 'Now' })).toHaveTextContent('Not used');
    await expect(canvasElement.querySelector('del, ins')).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await userEvent.click(page.getByRole('button', { name: 'Update' }));
    await expect(args.onAdd).toHaveBeenCalledWith(FILES);
  },
};
