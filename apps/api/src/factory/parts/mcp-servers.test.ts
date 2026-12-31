/**
 * A factory's MCP servers on the board as objects (mcp-servers.ts, `/api/namespaces/<factory>/mcpservers`): the record read where the
 * store keeps it, a server recorded and removed, each header as recorded, and the store's library of servers (`/api/mcpservers`), the user
 * library's beside Nemia's builtins — in a scratch store whose factory is filed with the package's own verb. Every write is read back from
 * disk, and every refusal is made to refuse, with the record as it was.
 *
 * The states are not read here: a read of one spawns a harness session, which no api test does. What the api answers of a record it
 * could not read states of is the thing to hold, and it is held: no `state` on each server, its `status.error` saying why.
 */
import { root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BUILTIN_SERVERS, builtinServers } from 'agent-orchestrator';
import { addFactory, recordText } from 'agent-orchestrator/testing';
import { type Status, TABLE_ACCEPT, tableLines, type Table } from 'objects';
import { scratch } from 'test-kit/scratch';
import { app } from '../../app.ts';

type McpServer = import('objects').McpServer;
type McpServerList = import('objects').McpServerList;

addFactory({ name: 'mcpmill', volumes: [scratch('nemia-api-servers-folder-')].map((r) => `${r}:rw`) });

const FILE = '/registry/servers/mcpmill';
const URL = '/api/namespaces/mcpmill/mcpservers';
const BUILTIN = '/api/mcpservers';

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body: unknown) =>
  app.request(url, { method, headers: json, body: typeof body === 'string' ? body : JSON.stringify(body) });

/** What the request answered, its status asserted. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

/** The record's text, or null: what a refusal must leave as it was. */
const held = () => recordText(root, FILE) ?? null;

/** A request refused with `status`, the Status it answered, and the record as it was. */
async function refused(res: () => Response | Promise<Response>, status: number) {
  const before = held();
  const answer = await res();
  const body = (await answer.json()) as Status;
  assert.equal(answer.status, status, JSON.stringify(body));
  assert.equal(held(), before, 'the record is as it was');
  return body;
}

describe("A person keeps a factory's MCP servers: none recorded, one recorded and read back with its state unread, each refusal leaving the record, the server removed, and Nemia's builtin servers offered", () => {
  const s = story(test);
  s.test('a factory with no record answers an empty list, and no state is unread: there was nothing to read', async () => {
    const read = await answered<McpServerList>(app.request(URL));
    assert.equal(read.kind, 'McpServerList');
    assert.deepEqual(read.items, [], 'no server, no ask, no spawn');
    assert.deepEqual(
      (await answered<McpServerList>(app.request(BUILTIN))).items.map((s) => s.metadata.name),
      ['github'],
      "and Nemia's builtin servers, offered whatever the record holds",
    );
  });
  s.test('a server recorded is read back off the record, with its state null while no state was read', async () => {
    await answered(
      send('PUT', `${URL}/github`, {
        url: 'https://api.githubcopilot.com/mcp/',
        headers: { 'X-MCP-Toolsets': 'actions,repos' },
        oauth: { clientId: 'Iv23liQBfm9prqhvXkuY', callbackPort: 8791 },
      }),
    );
    assert.deepEqual(JSON.parse(held()!), {
      servers: {
        github: {
          type: 'http',
          url: 'https://api.githubcopilot.com/mcp/',
          headers: { 'X-MCP-Toolsets': 'actions,repos' },
          oauth: { clientId: 'Iv23liQBfm9prqhvXkuY', callbackPort: 8791 },
        },
      },
    });
    const read = await answered<McpServerList>(app.request(URL));
    assert.equal(read.items.length, 1);
    const [github] = read.items;
    assert.equal(github.metadata.name, 'github');
    assert.equal(github.metadata.namespace, 'mcpmill');
    assert.equal(github.spec.url, 'https://api.githubcopilot.com/mcp/');
    assert.deepEqual(github.spec.headers, { 'X-MCP-Toolsets': 'actions,repos' }, 'a plain header is served as written');
    assert.equal(github.status?.state, undefined, 'no harness here to ask, so the state is unread — which is not an absence');
    assert.ok(github.status?.error, "and the read says why in the runtime's words");
    assert.deepEqual(await answered<McpServer>(app.request(`${URL}/github`)), github, 'got as it is listed');
  });
  s.test('a header that names a key of a Secret is recorded and served as the key, and one that is neither is refused', async () => {
    const headers = {
      'X-MCP-Toolsets': 'actions,repos',
      Authorization: { valueFrom: { secretKeyRef: { name: 'github', key: 'authorization' } } },
    };
    const put = await answered<McpServer>(send('PUT', `${URL}/github`, { url: 'https://api.githubcopilot.com/mcp/', headers }));
    assert.deepEqual(put.spec.headers, headers);
    assert.deepEqual((JSON.parse(held() ?? '{}') as { servers: { github: { headers: unknown } } }).servers.github.headers, headers);
    const [read] = (await answered<McpServerList>(app.request(URL))).items;
    assert.equal(read?.status?.state, undefined);
    assert.match(read?.status?.error ?? '', /github/, 'and it says the Secret it waits for');
    const neither = { url: 'https://api.githubcopilot.com/mcp/', headers: { Authorization: { valueFrom: {} } } };
    await refused(() => send('PUT', `${URL}/github`, neither), 400);
  });
  s.test("REFUSED: an Authorization header, a local server, a name that is no server's and a name that is no factory's", async () => {
    await refused(
      () => send('PUT', `${URL}/github`, { url: 'https://api.githubcopilot.com/mcp/', headers: { Authorization: 'Bearer x' } }),
      422,
    );
    const badName = await refused(() => send('PUT', `${URL}/Nope!`, { url: 'https://e.example/mcp' }), 422);
    assert.equal(badName.details?.causes?.[0]?.field, 'params.name');
    await refused(() => send('PUT', '/api/namespaces/Nope!/mcpservers/github', { url: 'https://e.example/mcp' }), 422);
    await refused(() => send('PUT', `${URL}/local`, { url: 'not-an-address' }), 422);
    await refused(() => app.request('/api/namespaces/Nope!/mcpservers'), 422);
    await refused(() => app.request('/api/namespaces/nosuch/mcpservers'), 404);
    assert.equal((await app.request('/api/factories/mcpmill/servers')).status, 404, 'the retired route answers nothing');
  });
  s.test('a server removed leaves the record, and one the factory does not record is 404', async () => {
    await refused(() => send('DELETE', `${URL}/nosuch`, {}), 404);
    assert.equal((await answered<McpServer>(send('DELETE', `${URL}/github`, {}))).metadata.name, 'github', 'answered what it took off');
    assert.equal(held(), null, 'the last server gone, the record is removed rather than left empty');
    assert.deepEqual((await answered<McpServerList>(app.request(URL))).items, []);
  });
  s.test('the builtin read answers what the builtin folder holds, a spec each and no namespace', async () => {
    const read = await answered<McpServerList>(app.request(BUILTIN));
    assert.equal(read.kind, 'McpServerList');
    assert.deepEqual(
      read.items.map((s) => [s.metadata.name, s.metadata.namespace, s.spec, s.status]),
      [
        [
          'github',
          undefined,
          {
            type: 'http',
            url: 'https://api.githubcopilot.com/mcp/',
            headers: { 'X-MCP-Toolsets': 'context,repos,issues,pull_requests,users,actions' },
            oauth: { clientId: 'Iv23liQBfm9prqhvXkuY' },
          },
          { origin: 'builtin', factories: [] },
        ],
      ],
      'GitHub, with its client id and its header as shipped, which names no secret, and no key that names a secret',
    );
  });
});

test("the library's servers: one recorded at the store's level, added by a factory, its removal refused naming the factory until the add is off; a builtin never removed", async () => {
  const docs = { url: 'https://docs.example/mcp', headers: { 'X-Toolsets': 'search' } };
  const put = await answered<McpServer>(send('PUT', `${BUILTIN}/docs`, docs));
  assert.deepEqual([put.metadata.namespace, put.status?.origin, put.spec.headers?.['X-Toolsets']], [undefined, 'user', 'search']);
  const kept = JSON.parse(fs.readFileSync(path.join(root, 'workflows', 'mcpservers.json'), 'utf8')) as { servers: Record<string, unknown> };
  assert.deepEqual(Object.keys(kept.servers), ['docs'], "kept at the store's level, its header's value with it");
  const added = await app.request('/api/namespaces/mcpmill/libraryadds/McpServer.docs', { method: 'PUT', headers: json, body: '{}' });
  assert.equal(added.status, 200, await added.clone().text());
  const listed = await answered<McpServerList>(app.request(BUILTIN));
  assert.deepEqual(listed.items.find((s) => s.metadata.name === 'docs')?.status?.factories, ['mcpmill']);
  const inUse = await send('DELETE', `${BUILTIN}/docs`, {});
  assert.equal(inUse.status, 409);
  assert.deepEqual(
    ((await inUse.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
      ?.users,
    ['mcpmill'],
    'the refusal names each factory that adds it',
  );
  const off = await app.request('/api/namespaces/mcpmill/libraryadds/McpServer.docs', { method: 'DELETE', headers: json, body: '{}' });
  assert.equal(off.status, 200, await off.clone().text());
  assert.equal((await answered<McpServer>(send('DELETE', `${BUILTIN}/docs`, {}))).metadata.name, 'docs');
  assert.equal((await send('DELETE', `${BUILTIN}/github`, {})).status, 422, 'a builtin is never removed');
  assert.equal((await send('PUT', '/api/mcpservers/no%20name', docs)).status, 422, 'a name the record refuses');
});

test("Nemia's builtin servers are the orchestrator package's own folder, never a folder of the checkout's team", () => {
  const pkg = path.resolve(import.meta.dirname, '..', '..', '..', '..', '..', 'packages', 'agent-orchestrator');
  assert.equal(path.relative(pkg, path.resolve(BUILTIN_SERVERS)), 'servers', 'the folder is packages/agent-orchestrator/servers');
  assert.ok(
    builtinServers(BUILTIN_SERVERS).some((s) => s.name === 'github'),
    "GitHub's hosted server is a builtin one",
  );
});

/** The cell of `row` under the column `name` of `table`. */
const cellOf = (table: Table, row: Table['rows'][number], name: string) =>
  row.cells[table.columnDefinitions.findIndex((c) => c.name === name)];

test("a factory's MCP servers asked as a Table answer a server's columns and a line each, a header named and never its value", async () => {
  await answered(send('PUT', `${URL}/docs`, { url: 'https://docs.example/mcp', headers: { 'X-Toolsets': 'secret-toolsets' } }));
  try {
    const res = await app.request(URL, { headers: { accept: TABLE_ACCEPT } });
    assert.equal(res.status, 200);
    const table = (await res.json()) as Table;
    assert.equal(table.kind, 'Table');
    assert.deepEqual(
      table.columnDefinitions.filter((c) => c.priority === 0).map((c) => c.name),
      ['Name', 'Origin', 'Type', 'Runs', 'State', 'Tools', 'Error', 'Factories'],
    );
    assert.equal(table.rows.length, 1);
    const [row] = table.rows;
    assert.ok(row);
    assert.equal(cellOf(table, row, 'Headers'), 'X-Toolsets');
    assert.ok(!JSON.stringify(table).includes('secret-toolsets'), "a header's value is in no cell");
    const lines = tableLines(table, { wide: false, showLabels: false, columns: [] });
    assert.equal(lines.length, 2, 'a header, then a line for the server');
    assert.match(lines[1] ?? '', /^docs\s+http\s+https:\/\/docs\.example\/mcp\s+unread/);
    assert.equal((await answered<McpServerList>(app.request(URL))).kind, 'McpServerList', 'a list asked for no Table is the list');
  } finally {
    await answered(send('DELETE', `${URL}/docs`, {}));
  }
});

describe('a person checks an MCP server PUT with ?dryRun=All: the refusals of the write and the server it would leave, its state not read, the record untouched', () => {
  test('REFUSED: an Authorization header is refused as the write refuses it, the record kept', async () => {
    const body = { url: 'https://dry.example/mcp', headers: { Authorization: 'Bearer x' } };
    const dry = await refused(() => send('PUT', `${URL}/dry?dryRun=All`, body), 422);
    assert.deepEqual(dry, await refused(() => send('PUT', `${URL}/dry`, body), 422));
  });
  test('a good PUT answers the McpServer with its headers as sent and no state, and records nothing', async () => {
    const before = held();
    const body = { url: 'https://dry.example/mcp', headers: { 'X-Toolsets': 'secret' } };
    const dried = await answered<McpServer & { written: { file: string } }>(send('PUT', `${URL}/dry?dryRun=All`, body));
    assert.equal(held(), before, 'nothing was recorded');
    assert.deepEqual([dried.spec.url, dried.spec.headers, dried.status?.state], [body.url, body.headers, undefined]);
    assert.equal(dried.written.file, FILE);
    const real = await answered<McpServer & { written: { file: string } }>(send('PUT', `${URL}/dry`, body));
    assert.deepEqual([dried.spec, dried.written], [real.spec, real.written]);
  });
});

describe('a person records a local MCP server: served as written with its install, a new version recorded over it, a bare command refused', () => {
  const local = (version: string) => ({
    type: 'stdio',
    package: { registryType: 'npm', identifier: 'some-server', version },
    args: ['--out', '${WF_STEP_FILES}'],
    env: { LOG: 'info' },
  });
  type Wrote = McpServer & { written: { was: string | null } };
  const s = story(test);
  s.test('recorded, it is served as written, its install at work and no state asked', async () => {
    const wrote = await answered<Wrote>(send('PUT', `${URL}/files`, local('1.2.3')));
    assert.deepEqual([wrote.spec, wrote.status, wrote.written.was], [local('1.2.3'), { install: { phase: 'installing' } }, null]);
  });
  s.test('a new version says the one it replaced', async () => {
    assert.equal((await answered<Wrote>(send('PUT', `${URL}/files`, local('1.2.4')))).written.was, 'some-server@1.2.3');
  });
  s.test('REFUSED 422: a bare command, a range, and a sign-in to it', async () => {
    await refused(() => send('PUT', `${URL}/files`, { command: 'npx', args: ['some-server'] }), 422);
    await refused(() => send('PUT', `${URL}/files`, local('^1.2.3')), 422);
    await refused(() => send('POST', `${URL}/files/sign-in`, {}), 422);
    await answered(send('DELETE', `${URL}/files`, {}));
  });
});
