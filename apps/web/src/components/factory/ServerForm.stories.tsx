import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { ServerForm } from './ServerForm';

/** The form that records an MCP server, the press on Local made: its fields come in along the choice, and the name typed stays. */
const meta: Meta<ComponentProps<typeof ServerForm> & { width: number }> = {
  title: 'Factory/ServerForm',
  args: { builtin: [], pending: false, onRecord: fn(), width: 720 },
  render: ({ width, ...form }) => (
    <div style={{ width }}>
      <ServerForm {...form} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The form of `canvas` with a name typed, then Local pressed. */
const localChosen = async (canvas: HTMLElement) => {
  const form = within(canvas);
  await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'files');
  await userEvent.click(form.getByRole('radio', { name: 'Local' }));
  await waitFor(() => expect(form.getByRole('textbox', { name: 'Package' })).toBeVisible());
  await expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('files');
  await expect(form.queryByRole('textbox', { name: 'Address' })).toBeNull();
  return form;
};

/** Local chosen, filled and recorded: what is sent is the package, its program, its arguments and its environment, and no address. */
export const Local: Story = {
  play: async ({ canvasElement, args }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Address' }), 'https://files.example/mcp');
    await localChosen(canvasElement);
    const record = form.getByRole('button', { name: 'Record' });
    await userEvent.type(form.getByRole('textbox', { name: 'Package' }), '@acme/files-server');
    await expect(record).toBeDisabled();
    await userEvent.type(form.getByRole('textbox', { name: 'Version' }), '1.2.3');
    await userEvent.type(form.getByRole('textbox', { name: 'Arguments' }), '--output-dir{enter}/tmp/out');
    await userEvent.type(form.getByRole('textbox', { name: 'Environment' }), 'LOG_LEVEL');
    await expect(record).toBeDisabled();
    await userEvent.type(form.getByRole('textbox', { name: 'Environment' }), '=info');
    await userEvent.type(form.getByRole('textbox', { name: 'Version' }), '{Enter}');
    await expect(args.onRecord, 'Enter in a line field records').toHaveBeenCalledTimes(1);
    await userEvent.click(record);
    await expect(args.onRecord, 'and so does Record, once').toHaveBeenCalledTimes(2);
    await expect(args.onRecord).toHaveBeenLastCalledWith('files', {
      type: 'stdio',
      package: { registryType: 'npm', identifier: '@acme/files-server', version: '1.2.3' },
      args: ['--output-dir', '/tmp/out'],
      env: { LOG_LEVEL: 'info' },
    });
    atRest();
  },
};

/** The remote form of `canvas` filled with a plain header and one from a Secret, and recorded: the header names the key, never a value. */
const headersGiven: Story['play'] = async ({ canvasElement, args, userEvent }) => {
  const form = within(canvasElement);
  await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'docs');
  await userEvent.type(form.getByRole('textbox', { name: 'Address' }), 'https://docs.example/mcp');
  await userEvent.type(form.getByRole('textbox', { name: 'Headers' }), 'X-Team');
  await expect(form.getByRole('button', { name: 'Record' })).toBeDisabled();
  await userEvent.type(form.getByRole('textbox', { name: 'Headers' }), '=nemia, mill');
  await userEvent.click(form.getByRole('button', { name: 'Add header' }));
  await userEvent.type(form.getByRole('textbox', { name: 'Header' }), 'Authorization');
  await userEvent.type(form.getByRole('textbox', { name: 'Secret' }), 'docs');
  await expect(form.getByRole('button', { name: 'Record' })).toBeDisabled();
  await userEvent.type(form.getByRole('textbox', { name: 'Key' }), 'token');
  await userEvent.click(form.getByRole('button', { name: 'Record' }));
  await expect(args.onRecord).toHaveBeenLastCalledWith('docs', {
    type: 'http',
    url: 'https://docs.example/mcp',
    headers: { 'X-Team': 'nemia, mill', Authorization: { valueFrom: { secretKeyRef: { name: 'docs', key: 'token' } } } },
  });
  await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  atRest();
};

/** A remote server's headers, a plain one a line and one from a Secret a row. */
export const Headers: Story = { play: headersGiven };

/** The same in a narrow column (360 px): the row's fields stack. */
export const HeadersNarrow: Story = { args: { width: 328 }, play: headersGiven };

/** Local chosen in a narrow column (360 px): the fields stack, and nothing scrolls sideways. */
export const LocalNarrow: Story = {
  args: { width: 328 },
  play: async ({ canvasElement }) => {
    await localChosen(canvasElement);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    atRest();
  },
};

/** A variable given from a Secret, named beside the plain ones, in a narrow column. */
export const LocalWithSecret: Story = {
  args: { width: 328 },
  play: async ({ canvasElement, args, userEvent }) => {
    const form = await localChosen(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Package' }), '@acme/notes');
    await userEvent.type(form.getByRole('textbox', { name: 'Version' }), '1.2.3');
    await userEvent.click(form.getByRole('button', { name: 'Add variable' }));
    await userEvent.type(form.getByRole('textbox', { name: 'Variable' }), 'TOKEN');
    await expect(form.getByRole('button', { name: 'Record' })).toBeDisabled();
    await userEvent.type(form.getByRole('textbox', { name: 'Secret' }), 'github');
    await userEvent.type(form.getByRole('textbox', { name: 'Key' }), 'token');
    await userEvent.click(form.getByRole('button', { name: 'Record' }));
    await expect(args.onRecord).toHaveBeenLastCalledWith(
      'files',
      expect.objectContaining({ env: { TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } } }),
    );
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    atRest();
  },
};
