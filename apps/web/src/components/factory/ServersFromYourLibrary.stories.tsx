import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { factoryServersQuery, signInStateQuery, type FactoryServer } from '@/lib/api/factories';
import { libraryAddsQuery, type FactoryAdd } from '@/lib/api/storeLibrary';
import { ServersFromYourLibrary } from './ServersFromYourLibrary';
import { seeded } from '../../../.storybook/fixtures/proposals';

/** A server of your library that runs on this machine. */
const FILES = {
  name: 'files',
  type: 'stdio',
  package: { registryType: 'npm', identifier: '@acme/files-server', version: '1.2.3' },
  command: 'files-stdio',
  args: ['--output-dir', '${WF_STEP_FILES}'],
  env: { LOG_LEVEL: 'info' },
} as const;

/** The servers of your library, as the MCP page's read lists them. */
const BUILTIN = [
  { name: 'github', type: 'http', url: 'https://api.githubcopilot.com/mcp/' },
  { name: 'linear', type: 'http', url: 'https://mcp.linear.app/mcp' },
  FILES,
];

/** The factory's own record: one server of the name `linear`, which is used before the library's. */
const OWN = [{ name: 'linear', type: 'http', url: 'https://own.example/mcp', state: null }];

/** The factory's adds: one that resolves, one the factory's own server shadows, one the library no longer holds. */
const ADDS: Record<'github' | 'linear' | 'gone' | 'files', FactoryAdd> = {
  files: { name: 'McpServer.files', kind: 'McpServer', item: 'files', state: 'resolved', shadowedBy: null, message: null },
  github: { name: 'McpServer.github', kind: 'McpServer', item: 'github', state: 'resolved', shadowedBy: null, message: null },
  linear: { name: 'McpServer.linear', kind: 'McpServer', item: 'linear', state: 'shadowed', shadowedBy: 'linear', message: null },
  gone: {
    name: 'McpServer.gone',
    kind: 'McpServer',
    item: 'gone',
    state: 'missing',
    shadowedBy: null,
    message: 'The library holds no MCP server gone. Remove the add, or add the server back to your library.',
  },
};

/** The section of a factory's MCP page that holds the servers it added from your library, one story a state. */
const meta: Meta<{ adds: readonly FactoryAdd[]; added?: readonly FactoryServer[]; reading?: boolean; width?: number }> = {
  title: 'Factory/ServersFromYourLibrary',
  args: { adds: [] },
  render: ({ adds, added = [], reading, width }) => (
    <QueryClientProvider
      client={seeded([
        [factoryServersQuery('mill').queryKey, { factory: 'mill', servers: OWN, added, builtin: BUILTIN }],
        [signInStateQuery('mill', 'github').queryKey, { state: 'none' }],
        ...(reading ? [] : ([[libraryAddsQuery('mill').queryKey, adds]] as const)),
      ])}
    >
      <div className="max-w-[900px] p-4" style={width === undefined ? undefined : { width }}>
        <ServersFromYourLibrary factory="mill" />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The adds are still read. */
export const Reading: Story = {
  args: { reading: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Reading servers…')).toBeVisible();
    await expect(canvasElement.querySelector('[data-server-add-none]')).toBeNull();
  },
};

/** Nothing added yet: the section says so and names what picks one. */
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-server-open]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-server-add-none]')).not.toBeNull();
  },
};

/** Two adds: one resolved, one the factory's own server of that name shadows. Each has Remove. */
export const Added: Story = {
  args: { adds: [ADDS.github, ADDS.linear] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-library-server="github"] [data-add-state]')).toBeNull();
    await expect(canvasElement.querySelector('[data-library-server="linear"] [data-add-state="shadowed"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-library-server="linear"]')).toHaveTextContent(
      "The factory's own linear is used first.",
    );
    await expect(canvasElement.querySelector('[data-server-remove="github"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-server-remove="linear"]')).not.toBeNull();
  },
};

/** An add the library no longer holds shows the api's words, and Remove, its fix. */
export const Missing: Story = {
  args: { adds: [ADDS.gone] },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-library-server="gone"]');
    await expect(row).toHaveTextContent('The library holds no MCP server gone.');
    await expect(row?.querySelector('[data-server-remove="gone"]')).not.toBeNull();
  },
};

/** An added server the harness says needs a sign-in shows its state and offers Sign in; the shadowed one, not listed, shows neither. */
const GITHUB_NEEDS_AUTH: FactoryServer = {
  name: 'github',
  type: 'http',
  url: 'https://api.githubcopilot.com/mcp/',
  oauth: { clientId: 'Iv23li' },
  state: 'needs-auth',
};

/** Added `github` needs a sign-in: its row draws the chip and Sign in, like a factory's own server. */
export const SignIn: Story = {
  args: { adds: [ADDS.github, ADDS.linear], added: [GITHUB_NEEDS_AUTH] },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-library-server="github"]');
    await expect(row?.querySelector('[data-server-state="needs-auth"]')).not.toBeNull();
    await expect(row?.querySelector('[data-server-sign-in="offer"]')).not.toBeNull();
    await expect(within(row as HTMLElement).getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-library-server="linear"] [data-server-state]')).toBeNull();
  },
};

/** The same at 360 px: the chip and the sign-in stack under the name, and nothing scrolls sideways. */
export const SignInNarrow: Story = {
  args: { adds: [ADDS.github, ADDS.linear], added: [GITHUB_NEEDS_AUTH], width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-library-server="github"] [data-server-sign-in="offer"]')).not.toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** A narrow column (360 px): the head wraps, rows stack their Remove, and nothing scrolls sideways. */
export const Narrow: Story = {
  args: { adds: [ADDS.github, ADDS.gone], width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** An added server that runs on this machine: its package, its tag, all it is started with, where its install stands, and no sign-in. */
export const OnThisMachine: Story = {
  args: { adds: [ADDS.files], added: [{ ...FILES, state: null, install: { phase: 'installed' } }] },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[data-library-server="files"]');
    for (const part of ['files-stdio · @acme/files-server@1.2.3', '--output-dir', '${WF_STEP_FILES}', 'LOG_LEVEL=info'])
      await expect(row).toHaveTextContent(part);
    await expect(row).toHaveTextContent('On this machine');
    await expect(row?.querySelector('[data-server-state="installed"]')).toBeVisible();
    await expect(row?.querySelector('[data-server-sign-in]')).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same at 360 px, its install failed. */
export const OnThisMachineNarrow: Story = {
  args: {
    adds: [ADDS.files],
    added: [{ ...FILES, state: null, install: { phase: 'failed', message: 'npm error notarget No matching version found.' } }],
    width: 360,
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-library-server="files"]')).toHaveTextContent('No matching version found');
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
