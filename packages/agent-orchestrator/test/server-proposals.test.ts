/**
 * An MCP server recorded by a proposal: a local one shown whole at the gate as a change that widens, and recorded as approved; the
 * library's shown the same way where a LibraryAdd brings it; and each refusal a direct write makes, made of a proposal too. Every rule
 * of a server is `servers.test.ts`'s and `local.test.ts`'s: here, that a proposal goes through them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { HEADER_MASK, type ProposedObject } from 'objects';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../place/memory/index.ts';
import { addFactoryAt, readFactoryServers, writeFactoryServers } from '../testing.ts';
import { approveProgram } from '../src/approval/approve.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import type { Env } from '../src/config/config.store.ts';
import { writeLibraryServers } from '../src/library/library.store.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { proposeProgram } from '../src/propose/propose.verb.ts';
import { runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { eachTest, runOver } from './placed.ts';

const ROOT = scratch('wf-server-proposals-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const FACTORY = 'acme';
addFactoryAt(ROOT, { name: FACTORY, volumes: [] });
const PLACE = { home: ROOT, repo: ROOT };
const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(testEngine().layer), program) satisfies Promise<A>;

const LOCAL = {
  type: 'stdio',
  package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' },
  args: ['--out', '${WF_STEP_FILES}'],
  env: { LOG: 'info' },
} as const;

const proposed = (object: ProposedObject) => run(proposeProgram(OWNER, FACTORY, { title: 'A server', objects: [object] }, PLACE));
const serverOf = (name: string, spec: unknown) => ({ kind: 'McpServer', metadata: { name }, spec }) as ProposedObject;
const tagOf = (made: Promise<unknown>) =>
  made.then(
    () => 'made',
    (err: { _tag?: string }) => err._tag,
  );

test('a local server proposed shows what it runs at the gate, and is recorded as approved', async () => {
  const p = await proposed(serverOf('files', LOCAL));
  assert.equal(p.status.widens, true);
  assert.deepEqual(p.status.changes[0]?.widenedBy, ['server files runs some-server@1.2.3 ["--out","${WF_STEP_FILES}"] {"LOG":"info"}']);
  assert.deepEqual(readFactoryServers(ROOT, FACTORY), {}, 'nothing is recorded while it waits');
  const applied = await run(approveProgram(OWNER, FACTORY, p.metadata.name, PLACE));
  assert.equal(applied.status.phase, 'applied', applied.status.message);
  assert.deepEqual(readFactoryServers(ROOT, FACTORY).files, LOCAL);
});

test("a library server added shows the library's server at the gate", async () => {
  writeLibraryServers(ROOT, { shared: LOCAL });
  const p = await proposed({ kind: 'LibraryAdd', metadata: { name: 'McpServer.shared' }, spec: { kind: 'McpServer', name: 'shared' } } as ProposedObject);
  assert.deepEqual(p.status.changes[0]?.widenedBy, ['server shared runs some-server@1.2.3 ["--out","${WF_STEP_FILES}"] {"LOG":"info"}']);
});

test('REFUSED Invalid at its filing: a bare command, and a header a direct write refuses', async () => {
  assert.equal(await tagOf(proposed(serverOf('bare', { command: 'npx', args: ['some-server'] }))), 'Invalid');
  const headers = { Authorization: 'Bearer x' };
  assert.equal(await tagOf(proposed(serverOf('docs', { type: 'http', url: 'https://docs.example/mcp', headers }))), 'Invalid');
});

test('a masked header proposed keeps the value the record holds, and one with no value held is not applied', async () => {
  writeFactoryServers(ROOT, FACTORY, { docs: { type: 'http', url: 'https://docs.example/mcp', headers: { 'X-Key': 'kept' } } });
  const applied = async (headers: Record<string, string>) => {
    const now = await run(currentOf(PLACE, FACTORY, 'McpServer', 'docs'));
    const server = serverOf('docs', { type: 'http', url: 'https://docs.example/v2', headers });
    const p = await proposed({ ...server, metadata: { name: 'docs', resourceVersion: now.version ?? undefined } } as ProposedObject);
    return run(approveProgram(OWNER, FACTORY, p.metadata.name, PLACE)).then(
      (a) => a.status.phase,
      () => 'refused',
    );
  };
  assert.equal(await applied({ 'X-Key': HEADER_MASK }), 'applied');
  const docs = { type: 'http', url: 'https://docs.example/v2', headers: { 'X-Key': 'kept' } };
  assert.deepEqual(readFactoryServers(ROOT, FACTORY).docs, docs);
  assert.notEqual(await applied({ 'X-New': HEADER_MASK }), 'applied');
  assert.deepEqual(readFactoryServers(ROOT, FACTORY).docs, docs, 'the record is as it was');
});
