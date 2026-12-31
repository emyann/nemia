/**
 * An MCP server recorded by a proposal: a local one shown whole at the gate as a change that widens, and recorded as approved; the
 * library's shown the same way where a LibraryAdd brings it, and written as shown; and each refusal a direct write makes, made of a
 * proposal too. Every rule of a server is `servers.test.ts`'s and `local.test.ts`'s: here, that a proposal goes through them.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import type { ProposedObject } from 'objects';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../place/memory/index.ts';
import { addFactoryAt, readFactoryServers, writeFactoryServers } from '../testing.ts';
import { approveProgram } from '../src/approval/approve.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import type { Env } from '../src/config/config.store.ts';
import { FORMER_HEADER_MASK } from '../src/former/header-mask.ts';
import { writeLibraryServers } from '../src/library/library.store.ts';
import { addedServers, libraryAddWritten } from '../src/library/library.verb.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { proposalMade, proposeProgram, undoProgram } from '../src/propose/propose.verb.ts';
import { runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { eachTest, runOver } from './placed.ts';
import { story } from './story.ts';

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
  const p = await proposed({
    kind: 'LibraryAdd',
    metadata: { name: 'McpServer.shared' },
    spec: { kind: 'McpServer', name: 'shared' },
  });
  assert.deepEqual(p.status.changes[0]?.widenedBy, ['server shared runs some-server@1.2.3 ["--out","${WF_STEP_FILES}"] {"LOG":"info"}']);
});

describe("a library's local server added by a proposal: what was shown is what is written, whatever the library holds since", () => {
  const at = (version: string) => ({ ...LOCAL, package: { ...LOCAL.package, version } });
  const add = (verb: 'create' | 'update', more: { resourceVersion?: string; server?: unknown } = {}) => {
    const { resourceVersion, server } = more;
    const metadata = { name: 'McpServer.moving', ...(resourceVersion !== undefined && { resourceVersion }) };
    return { kind: 'LibraryAdd', verb, metadata, spec: { kind: 'McpServer', name: 'moving', ...(server !== undefined && { server }) } };
  };
  const approved = (name: string) => run(approveProgram(OWNER, FACTORY, name, PLACE));
  const now = async () => (await run(currentOf(PLACE, FACTORY, 'LibraryAdd', 'McpServer.moving'))).version ?? '';
  const runs = () => addedServers(ROOT, FACTORY).moving;
  const s = story(test);

  s.test('approved after the library moved, the version shown is written', async () => {
    writeLibraryServers(ROOT, { moving: at('1.2.3') });
    const p = await proposed(add('create') as ProposedObject);
    writeLibraryServers(ROOT, { moving: at('1.3.0') });
    assert.equal((await approved(p.metadata.name)).status.phase, 'applied');
    assert.deepEqual(runs(), at('1.2.3'));
  });

  s.test('an update widens by the whole new line, and its undo puts the version before back', async () => {
    const p = await proposed(add('update', { resourceVersion: await now() }) as ProposedObject);
    assert.deepEqual(p.status.changes[0]?.widenedBy, ['server moving runs some-server@1.3.0 ["--out","${WF_STEP_FILES}"] {"LOG":"info"}']);
    assert.equal((await approved(p.metadata.name)).status.phase, 'applied');
    assert.deepEqual(runs(), at('1.3.0'));
    const undone = await run(undoProgram(OWNER, FACTORY, p.metadata.name, PLACE));
    assert.equal((await approved(undone.metadata.name)).status.phase, 'applied');
    assert.deepEqual(runs(), at('1.2.3'));
  });

  s.test("REFUSED: a proposal read before the factory's copy changed is stale, and what runs stays", async () => {
    const p = await proposed(add('update', { resourceVersion: await now() }) as ProposedObject);
    writeLibraryServers(ROOT, { moving: at('1.4.0') });
    await run(libraryAddWritten(FACTORY, 'add', 'McpServer.moving'));
    const phase = await approved(p.metadata.name).then(
      (a) => a.status.phase,
      () => 'refused',
    );
    assert.notEqual(phase, 'applied');
    assert.deepEqual(runs(), at('1.4.0'));
  });

  s.test('REFUSED: a server given that the library does not hold now, a remote one, and an item of a gate that gives none', async () => {
    const resourceVersion = await now();
    const update = (server: unknown) => tagOf(proposed(add('update', { resourceVersion, server }) as ProposedObject));
    assert.equal(await update(at('9.9.9')), 'Conflict');
    assert.equal(await update({ type: 'http', url: 'https://e.example/mcp' }), 'Conflict');
    const gated = (server?: unknown) => {
      const objects = [add('update', { resourceVersion, server })];
      return tagOf(run(proposalMade(OWNER, FACTORY, { title: 'A gate item', objects }, PLACE, false, 'run-step-item')));
    };
    assert.equal(await gated(), 'Invalid');
    assert.equal(await gated(at('1.4.0')), 'made');
  });
});

test('REFUSED Invalid at its filing: a bare command, and a header a direct write refuses', async () => {
  assert.equal(await tagOf(proposed(serverOf('bare', { command: 'npx', args: ['some-server'] }))), 'Invalid');
  const headers = { Authorization: 'Bearer x' };
  assert.equal(await tagOf(proposed(serverOf('docs', { type: 'http', url: 'https://docs.example/mcp', headers }))), 'Invalid');
});

describe('a header that names a key of a Secret shows at the gate, where it is new or is sent somewhere new', () => {
  const REFERENCE = { valueFrom: { secretKeyRef: { name: 'docs', key: 'authorization' } } };
  const at = (url: string, headers: Record<string, unknown>) => ({ type: 'http', url, headers });
  const widenedBy = async (spec: unknown) => {
    const now = await run(currentOf(PLACE, FACTORY, 'McpServer', 'docs'));
    const p = await proposed({ ...serverOf('docs', spec), metadata: { name: 'docs', resourceVersion: now.version ?? undefined } });
    return p.status.changes[0]?.widenedBy;
  };
  const sent = (url: string) => `server docs: secret docs/authorization as the header Authorization, sent to ${url}`;
  const s = story(test);

  s.test('newly named, it is listed with the address it is sent to', async () => {
    writeFactoryServers(ROOT, FACTORY, { docs: { type: 'http', url: 'https://docs.example/mcp', headers: { 'X-Key': 'plain' } } });
    const listed = await widenedBy(at('https://docs.example/mcp', { 'X-Key': 'plain', Authorization: REFERENCE }));
    assert.ok(listed?.includes(sent('https://docs.example/mcp')), JSON.stringify(listed));
  });

  s.test('already named, it is listed again only where the address changes', async () => {
    writeFactoryServers(ROOT, FACTORY, {
      docs: { type: 'http', url: 'https://docs.example/mcp', headers: { Authorization: REFERENCE } },
    });
    const line = sent('https://docs.example/mcp');
    assert.ok(!(await widenedBy(at('https://docs.example/mcp', { Authorization: REFERENCE, 'X-Key': 'plain' })))?.includes(line));
    assert.ok(
      (await widenedBy(at('https://other.example/mcp', { Authorization: REFERENCE })))?.includes(sent('https://other.example/mcp')),
    );
  });

  s.test('REFUSED Invalid at its filing: the mask a release before this one served', async () => {
    assert.equal(await tagOf(proposed(serverOf('docs', at('https://docs.example/mcp', { 'X-Key': FORMER_HEADER_MASK })))), 'Invalid');
  });
});
