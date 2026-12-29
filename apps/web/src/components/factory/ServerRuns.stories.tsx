import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import type { FactoryServer } from '@/lib/api/factories';
import { ServerRow } from './FactoryServers';

/** A server that runs on this machine, as its factory records it, its install standing as `install` says. */
const local = (install: FactoryServer['install'], more: Partial<FactoryServer> = {}) =>
  ({
    name: 'files',
    type: 'stdio',
    package: { registryType: 'npm', identifier: '@acme/files-server', version: '1.2.3' },
    args: ['--output-dir', '${WF_STEP_FILES}'],
    env: { LOG_LEVEL: 'info' },
    state: null,
    install,
    ...more,
  }) satisfies FactoryServer;

/** What npm says of a version it does not have, long, with a path no space breaks. */
const REFUSED = [
  'npm error code ETARGET',
  'npm error notarget No matching version found for @acme/files-server@1.2.3.',
  'npm error A complete log of this run can be found in: /home/ada/.agent-workflows/tools/mcp/npm/5f1c0a9be27d4c6380aa91d2.installing/.cache/_logs/2026-12-29T02_10_11_120Z-debug-0.log',
].join('\n');

/** A local server's row where an MCP server is listed: what it runs, how it is started, and where its install stands. */
const meta: Meta<{ server: FactoryServer; width: number }> = {
  title: 'Factory/ServerRuns',
  args: { server: local({ phase: 'installed' }), width: 900 },
  render: ({ server, width }) => (
    <ul style={{ width }}>
      <ServerRow server={server} pending={false} onRemove={fn()} />
    </ul>
  ),
  play: async ({ canvasElement, args }) => {
    const row = within(canvasElement);
    await expect(row.getByText('On this machine')).toBeVisible();
    await expect(canvasElement.querySelector('[data-server-runs]')).toHaveTextContent('@acme/files-server@1.2.3');
    await expect(canvasElement.querySelector(`[data-server-state="${args.server.install?.phase}"]`)).toBeVisible();
    await expect(row.queryByRole('button', { name: 'Sign in' })).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Installed: its arguments beside its environment, where there is room. */
export const Installed: Story = {};

/** Its package is being installed, and it starts a program of the package it names. */
export const Installing: Story = { args: { server: local({ phase: 'installing' }, { command: 'files' }) } };

/** The install failed: npm's own words, whole. */
export const Failed: Story = { args: { server: local({ phase: 'failed', message: REFUSED }) } };

/** The failed one in a narrow column (360 px): everything stacks, a long word breaks, and nothing scrolls sideways. */
export const FailedNarrow: Story = {
  args: { server: local({ phase: 'failed', message: REFUSED }, { command: 'files' }), width: 328 },
};
