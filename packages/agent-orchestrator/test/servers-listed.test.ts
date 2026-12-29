/**
 * A factory's MCP servers as its sessions are handed them (`FACTORY_SERVERS`, `mcpServerList`): its own record, and the library servers
 * it added that the record does not name, each marked `origin`, with every state read in one ask of the engine (`testEngine` counts them).
 *
 * The record keeps a name it shares with an add; an add the library cannot be read for is left out; the record alone is what a proposal
 * reads (`mcpServerObject` from `recorded`); and an add is taken off by the library's own verb, which the refusal names.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../place/memory/index.ts';
import { eachTest, runOver } from './placed.ts';
import { engineOf, runWith as runEngine } from '../src/runtime-client.ts';
import { FACTORY_SERVER_RM, FACTORY_SERVERS } from '../src/factory/servers/servers.verb.ts';
import { refusedAbout } from './assessed.ts';
import { mcpServerList, mcpServerMetadata, mcpServerObject } from '../src/factory/object/mcp-server.verb.ts';
import { libraryAddsFile, writeLibraryAdds, writeLibraryServers } from '../src/library/library.store.ts';
import { addFactoryAt, writeFactoryServers } from '../testing.ts';

const ROOT = process.env.WF_ROOT ?? '';

const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer);
const engine = eachTest(testEngine);

let n = 0;
const factory = eachTest(() => {
  const name = `listed${++n}`;
  addFactoryAt(ROOT, { name, volumes: [] });
  return name;
});

const DOCS = { type: 'http', url: 'https://docs.example/mcp' } as const;
const NOTES = { type: 'http', url: 'https://notes.example/mcp' } as const;
/** A local server: started by a read of its state, it would run its package's program outside any wall. */
const FILES = { type: 'stdio', package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' } } as const;
const OWN_GITHUB = { type: 'http', url: 'https://own.example/github' } as const;

/** The factory's list, over the planted engine. */
const listed = async () => {
  stand();
  const { servers } = await runWith(engineOf(engine().layer), FACTORY_SERVERS.handler({ factory: factory() }));
  return servers;
};

/** The factory adds the builtin `github` and the library's `notes`. */
const adds = () => {
  writeLibraryServers(ROOT, { notes: NOTES });
  writeLibraryAdds(ROOT, factory(), [
    { kind: 'McpServer', name: 'github' },
    { kind: 'McpServer', name: 'notes' },
  ]);
};

test('the list holds the record and each add marked by origin, every state read in one ask', async () => {
  writeFactoryServers(ROOT, factory(), { docs: DOCS });
  adds();
  engine().plantMcpState('github', { status: 'needs-auth' });
  engine().plantMcpState('notes', { status: 'connected', tools: 3 });
  engine().plantMcpState('docs', { status: 'failed' });
  const servers = await listed();
  assert.deepEqual(
    servers.map((s) => [s.name, s.origin, s.state]),
    [
      ['docs', undefined, 'failed'],
      ['github', 'builtin', 'needs-auth'],
      ['notes', 'user', 'connected'],
    ],
  );
  assert.equal(engine().mcpReads.length, 1, 'one ask');
  assert.deepEqual([...engine().mcpReads[0]].sort(), ['docs', 'github', 'notes']);
});

test("the record's own server wins a name an add holds, and is read once", async () => {
  writeFactoryServers(ROOT, factory(), { github: OWN_GITHUB });
  adds();
  const servers = await listed();
  const github = servers.filter((s) => s.name === 'github');
  assert.equal(github.length, 1);
  assert.equal(github[0].origin, undefined);
  assert.deepEqual('url' in github[0] && github[0].url, OWN_GITHUB.url);
  assert.equal(engine().mcpReads.length, 1);
});

test('adds that cannot be read are left out, and the record is listed', async () => {
  writeFactoryServers(ROOT, factory(), { docs: DOCS });
  const adds = libraryAddsFile(ROOT, factory());
  fs.mkdirSync(path.dirname(adds), { recursive: true });
  fs.writeFileSync(adds, '{');
  assert.deepEqual(
    (await listed()).map((s) => s.name),
    ['docs'],
  );
});

test('the object read serves an add with its origin, and the recorded read does not find it', async () => {
  adds();
  stand();
  const e = engineOf(engine().layer);
  const list = await runWith(e, mcpServerList(ROOT, factory(), {}));
  assert.equal(list.items.find((s) => s.metadata.name === 'github')?.status?.origin, 'builtin');
  const one = await runWith(e, mcpServerObject(ROOT, factory(), 'github'));
  assert.equal(one.status?.origin, 'builtin');
  await assert.rejects(runWith(e, mcpServerObject(ROOT, factory(), 'github', 'recorded')), { _tag: 'NotFound' });
});

test('the metadata read finds an add and asks the engine nothing', async () => {
  adds();
  stand();
  const meta = await runWith(engineOf(engine().layer), mcpServerMetadata(ROOT, factory(), 'github'));
  assert.equal(meta.metadata.name, 'github');
  assert.deepEqual(engine().mcpReads, []);
});

test('an add is not taken off the record: the refusal carries its way out, and one of a server recorded nowhere carries none', async () => {
  adds();
  stand();
  const e = engineOf(engine().layer);
  await assert.rejects(
    runWith(e, FACTORY_SERVER_RM.handler({ factory: factory(), server: 'github' })),
    refusedAbout('NotFound', { kind: 'McpServer', name: 'github' }, ['Take it off the factory']),
  );
  await assert.rejects(
    runWith(e, FACTORY_SERVER_RM.handler({ factory: factory(), server: 'nowhere' })),
    refusedAbout('NotFound', { kind: 'McpServer', name: 'nowhere' }),
  );
});

test('a local server is listed with where its install stands, and its state is asked of nobody: the harness would start it', async () => {
  writeFactoryServers(ROOT, factory(), { docs: DOCS, files: FILES });
  engine().plantMcpState('docs', { status: 'connected', tools: 3 });
  const servers = await listed();
  assert.deepEqual(
    servers.map((s) => [s.name, s.state, s.install?.phase]),
    [
      ['docs', 'connected', undefined],
      ['files', null, 'installing'],
    ],
  );
  assert.deepEqual(engine().mcpReads, [['docs']], 'the remote one alone');
});

test('a factory with only local servers asks the harness nothing', async () => {
  writeFactoryServers(ROOT, factory(), { files: FILES });
  assert.equal((await listed()).length, 1);
  assert.deepEqual(engine().mcpReads, []);
});
