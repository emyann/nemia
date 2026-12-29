import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { LibraryAdd, McpServer } from 'objects';
import { expect, waitFor, within } from 'storybook/test';
import { factoryServersQuery, signInStateQuery, type BuiltinServer, type FactoryServer } from '@/lib/api/factories';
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

/** The factory's copy of `files`, added before the library took 1.2.3: the version, an argument and a level of its log are others. */
const COPIED: FactoryServer = {
  ...FILES,
  package: { ...FILES.package, version: '1.1.0' },
  args: ['--read-only', '--output-dir', '${WF_STEP_FILES}'],
  env: { LOG_LEVEL: 'warn' },
  state: null,
  install: { phase: 'installed' },
};

/** The servers of your library, as the MCP page's read lists them. */
const BUILTIN = [
  { name: 'github', type: 'http', url: 'https://api.githubcopilot.com/mcp/' },
  { name: 'linear', type: 'http', url: 'https://mcp.linear.app/mcp' },
  FILES,
];

/** The factory's own record: one server of the name `linear`, which is used before the library's. */
const OWN = [{ name: 'linear', type: 'http', url: 'https://own.example/mcp', state: null }];

/** The factory's adds: one that resolves, one the factory's own server shadows, one the library no longer holds. */
const ADDS: Record<'github' | 'linear' | 'gone' | 'files' | 'behind' | 'kept', FactoryAdd> = {
  files: { name: 'McpServer.files', kind: 'McpServer', item: 'files', state: 'resolved', shadowedBy: null, message: null },
  behind: {
    name: 'McpServer.files',
    kind: 'McpServer',
    item: 'files',
    state: 'behind',
    shadowedBy: null,
    message: 'The library holds another files. Add it again to run that one.',
    server: COPIED,
  },
  kept: {
    name: 'McpServer.notes',
    kind: 'McpServer',
    item: 'notes',
    state: 'missing',
    shadowedBy: null,
    message: 'The library holds no MCP server notes. The factory still runs its copy.',
    server: { ...COPIED, name: 'notes' },
  },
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

/** The library took another version: the row draws the copy that runs, says what the library holds in one quiet line, and offers Update. */
export const Behind: Story = {
  args: { adds: [ADDS.behind, ADDS.github], added: [COPIED] },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[data-library-server="files"]');
    for (const part of ['@acme/files-server@1.1.0', '--read-only', 'LOG_LEVEL=warn', '1.2.3 in your library'])
      await expect(row).toHaveTextContent(part);
    await expect(row?.querySelector('[data-add-state="behind"]')).toBeVisible();
    await expect(within(row!).getByRole('button', { name: 'Update files' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-library-server="github"] [data-server-update]')).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same at 360 px: the tag and the two buttons wrap under the texts. */
export const BehindNarrow: Story = { args: { ...Behind.args, width: 360 }, play: Behind.play };

/** The library holds it no more, and the factory still runs its copy: the row draws the copy, and offers no Update. */
export const MissingRunsItsCopy: Story = {
  args: { adds: [ADDS.kept], added: [{ ...COPIED, name: 'notes' }] },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-library-server="notes"]');
    await expect(row).toHaveTextContent('@acme/files-server@1.1.0');
    await expect(row?.querySelector('[data-add-state="missing"]')).toBeVisible();
    await expect(row?.querySelector('[data-server-update]')).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same at 360 px. */
export const MissingRunsItsCopyNarrow: Story = { args: { ...MissingRunsItsCopy.args, width: 360 }, play: MissingRunsItsCopy.play };

/** What the updating stories' api holds: the server the factory runs, and each body an add was written with. */
const api: { runs: Omit<BuiltinServer, 'name'>; sent: unknown[]; refuses: boolean } = { runs: FILES, sent: [], refuses: false };

/** `server` without its name, as an object's spec holds it. */
const specOf = ({ type, package: pack, command, args, env }: BuiltinServer) => ({ type, package: pack, command, args, env });

/** What every object of the updating stories says of its write. */
const WRITTEN = { creationTimestamp: '2026-11-15T18:00:00.000Z', resourceVersion: '1' };

/** The add as the api serves it: behind until its copy is the library's. */
const served = () =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'LibraryAdd',
    metadata: { name: 'McpServer.files', namespace: 'mill', ...WRITTEN },
    spec: { kind: 'McpServer', name: 'files', server: api.runs },
    status: { state: api.runs.package?.version === FILES.package.version ? 'resolved' : 'behind', origin: 'user', recorded: true },
  }) satisfies LibraryAdd;

/** An MCP server of the library or of the factory, as the api serves it. */
const serverOf = (spec: McpServer['spec'], status: McpServer['status']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'McpServer',
    metadata: { name: 'files', ...WRITTEN },
    spec,
    status: { origin: 'user', ...status },
  }) satisfies McpServer;

/** A list of `kind` holding `items`, as the api answers one. */
const listOf = (kind: string, items: readonly object[]) =>
  HttpResponse.json({ apiVersion: 'nemia/v1', kind, metadata: { resourceVersion: '1' }, items });

/** The section over an api that holds the copy `COPIED` and takes the update, or refuses it. */
const overAnApi = (refuses: boolean) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    beforeEach: () => {
      Object.assign(api, { runs: specOf(COPIED), sent: [], refuses });
      client.clear();
    },
    parameters: {
      msw: [
        http.get('/api/namespaces/mill/libraryadds', () => listOf('LibraryAddList', [served()])),
        http.get('/api/namespaces/mill/mcpservers', () =>
          listOf('McpServerList', [serverOf(api.runs, { install: { phase: 'installed' } })]),
        ),
        http.get('/api/mcpservers', () => listOf('McpServerList', [serverOf(specOf(FILES), {})])),
        http.put('/api/namespaces/mill/libraryadds/McpServer.files', async ({ request }) => {
          const body = (await request.json()) as { server: typeof api.runs };
          api.sent.push(body);
          if (api.refuses) return HttpResponse.json({ code: 'Conflict', message: 'The library changed files since.' }, { status: 409 });
          api.runs = body.server;
          return HttpResponse.json(served());
        }),
      ],
    },
    render: () => (
      <QueryClientProvider client={client}>
        <div className="max-w-[900px] p-4">
          <ServersFromYourLibrary factory="mill" />
        </div>
      </QueryClientProvider>
    ),
  } satisfies Story;
};

/**
 * Update, pressed: the box opens on that server with all it is started with, the arguments and the environment that change marked on both
 * sides, before anything is written. Its Update sends the server it drew, and the row then draws that one, its tag, line and button gone.
 */
export const Updates: Story = {
  ...overAnApi(false),
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Update files' }));
    const box = await body.findByRole('dialog', { name: 'Update files' });
    const [now, next] = [within(box).getByRole('region', { name: 'Now' }), within(box).getByRole('region', { name: 'Update to' })];
    for (const part of ['@acme/files-server@1.1.0', '--read-only', 'LOG_LEVEL=warn']) await expect(now).toHaveTextContent(part);
    for (const part of ['@acme/files-server@1.2.3', '--output-dir', 'LOG_LEVEL=info']) await expect(next).toHaveTextContent(part);
    await expect(api.sent).toEqual([]);
    await userEvent.click(within(box).getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await expect(api.sent).toEqual([{ server: specOf(FILES) }]);
    await waitFor(() => expect(canvasElement.querySelector('[data-add-state], [data-server-update], [data-library-holds]')).toBeNull());
    await expect(canvasElement.querySelector('[data-library-server="files"]')).toHaveTextContent('@acme/files-server@1.2.3');
  },
};

/** The library moved again while the box was open: the api's words are shown in it, and the row still runs its copy. */
export const UpdateRefused: Story = {
  ...overAnApi(true),
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Update files' }));
    const box = await body.findByRole('dialog', { name: 'Update files' });
    await userEvent.click(within(box).getByRole('button', { name: 'Update' }));
    await expect(await within(box).findByText(/The library changed files since/)).toBeVisible();
    await expect(canvasElement.querySelector('[data-library-server="files"]')).toHaveTextContent('@acme/files-server@1.1.0');
  },
};
