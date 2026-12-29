import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { LibraryAdd, McpServer } from 'objects';
import { expect, waitFor, within } from 'storybook/test';
import { factoryServersQuery, type BuiltinServer, type FactoryServer } from '@/lib/api/factories';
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

/** The add of `files`, behind your library. */
const BEHIND: FactoryAdd = {
  name: 'McpServer.files',
  kind: 'McpServer',
  item: 'files',
  state: 'behind',
  shadowedBy: null,
  message: 'The library holds another files. Add it again to run that one.',
  server: COPIED,
};

/** The add of `notes`, which your library no longer holds, with the copy the factory runs. */
const KEPT: FactoryAdd = {
  name: 'McpServer.notes',
  kind: 'McpServer',
  item: 'notes',
  state: 'missing',
  shadowedBy: null,
  message: 'The library holds no MCP server notes. The factory still runs its copy.',
  server: { ...COPIED, name: 'notes' },
};

/** The factory's servers copied from your library, where it has moved since: one story a state, then its Update pressed. */
const meta: Meta<{ add: FactoryAdd; added: FactoryServer; width?: number }> = {
  title: 'Factory/ServersBehind',
  args: { add: BEHIND, added: COPIED },
  render: ({ add, added, width }) => (
    <QueryClientProvider
      client={seeded([
        [factoryServersQuery('mill').queryKey, { factory: 'mill', servers: [], added: [added], builtin: [FILES] }],
        [libraryAddsQuery('mill').queryKey, [add]],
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

/** The library took another version: the row draws the copy that runs, says what the library holds in one quiet line, and offers Update. */
export const Behind: Story = {
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[data-library-server="files"]');
    for (const part of ['@acme/files-server@1.1.0', '--read-only', 'LOG_LEVEL=warn', '1.2.3 in your library'])
      await expect(row).toHaveTextContent(part);
    await expect(row?.querySelector('[data-add-state="behind"]')).toBeVisible();
    await expect(within(row!).getByRole('button', { name: 'Update files' })).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same at 360 px: the tag and the two buttons wrap under the texts. */
export const BehindNarrow: Story = { args: { width: 360 }, play: Behind.play };

/** The library holds it no more, and the factory still runs its copy: the row draws the copy, and offers no Update. */
export const MissingRunsItsCopy: Story = {
  args: { add: KEPT, added: { ...COPIED, name: 'notes' } },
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

/** What the updating stories' api holds: the server the factory runs, undefined where it holds no copy, and each body sent to it. */
const api: { runs: Omit<BuiltinServer, 'name'> | undefined; sent: unknown[]; refuses: boolean } = { runs: FILES, sent: [], refuses: false };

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
    spec: { kind: 'McpServer', name: 'files', ...(api.runs !== undefined && { server: api.runs }) },
    status: { state: api.runs?.package?.version === FILES.package.version ? 'resolved' : 'behind', origin: 'user', recorded: true },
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

/** The section over an api that holds `copy`, undefined for an add with none, and takes the update, or refuses it. */
const overAnApi = (refuses: boolean, copy: BuiltinServer | undefined) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    beforeEach: () => {
      Object.assign(api, { runs: copy && specOf(copy), sent: [], refuses });
      client.clear();
    },
    parameters: {
      msw: [
        http.get('/api/namespaces/mill/libraryadds', () => listOf('LibraryAddList', [served()])),
        http.get('/api/namespaces/mill/mcpservers', () =>
          listOf('McpServerList', api.runs === undefined ? [] : [serverOf(api.runs, { install: { phase: 'installed' } })]),
        ),
        http.get('/api/mcpservers', () => listOf('McpServerList', [serverOf(specOf(FILES), {})])),
        http.put('/api/namespaces/mill/libraryadds/McpServer.files', async ({ request }) => {
          const body = (await request.json()) as { server: NonNullable<typeof api.runs> };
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
  ...overAnApi(false, COPIED),
  tags: ['network'],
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
    await waitFor(() => expect(canvasElement.querySelector('[data-library-server="files"]')).toHaveTextContent('@acme/files-server@1.2.3'));
  },
};

/** The library moved again while the box was open: the api's words are shown in it, and the row still runs its copy. */
export const UpdateRefused: Story = {
  ...overAnApi(true, COPIED),
  tags: ['network', 'overlay'],
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Update files' }));
    const box = await body.findByRole('dialog', { name: 'Update files' });
    await userEvent.click(within(box).getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(within(box).getByText(/The library changed files since/)).toBeVisible());
    await expect(canvasElement.querySelector('[data-library-server="files"]')).toHaveTextContent('@acme/files-server@1.1.0');
  },
};

/** The library took a local server where the add was a link: the row draws no server as running, says so in its line, and offers Update. */
export const BehindNoCopy: Story = {
  ...overAnApi(false, undefined),
  tags: ['network'],
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Update files' })).toBeVisible());
    const row = canvasElement.querySelector('[data-library-server="files"]');
    await expect(row).toHaveTextContent('Not used until updated');
    await expect(row?.querySelector('[data-server-runs]')).toBeNull();
  },
};

/** Its Update, pressed: the box says none is used now, draws the server that would run, sends that one, and the row then runs it. */
export const UpdatesNoCopy: Story = {
  ...overAnApi(false, undefined),
  tags: ['network'],
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Update files' }));
    const box = await body.findByRole('dialog', { name: 'Update files' });
    await waitFor(() => expect(within(box).getByRole('region', { name: 'Now' })).toHaveTextContent('Not used'));
    const next = within(box).getByRole('region', { name: 'Update to' });
    for (const part of ['@acme/files-server@1.2.3', '--output-dir', 'LOG_LEVEL=info']) await expect(next).toHaveTextContent(part);
    await expect(api.sent).toEqual([]);
    await userEvent.click(within(box).getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await expect(api.sent).toEqual([{ server: specOf(FILES) }]);
    await waitFor(() => expect(canvasElement.querySelector('[data-add-state]')).toBeNull());
    await waitFor(() => expect(canvasElement.querySelector('[data-library-server="files"]')).toHaveTextContent('@acme/files-server@1.2.3'));
  },
};
