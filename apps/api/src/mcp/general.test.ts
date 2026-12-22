/**
 * The general tools of the port (`get`, `apply`, `delete`, `label`, `copy`), one test for each wiring of a call into the endpoint found for
 * its kind at call time: the request the app's own fetch received, by method and path, through a watching spy that hands each on to the
 * app. The rule that finds the endpoint is proved by `objects`' contract (`kind-route.contract.ts`), not restated here.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { CLI_VERBS, TABLE, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { Api } from 'objects';
import { appOver, eachTest } from '../../test/placed.ts';
import { called } from './port.ts';
import { portTools } from './tools.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

/** A token of the person's, minted for this file through the package's token door. */
const personToken = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).standing.mint('general-laptop', 'owner', 'owner');
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

/** The tool of a general verb, as the port lists it. */
const general = (name: string) => {
  const found = portTools(TABLE, CLI_VERBS, Api).find((t) => t.kind === 'general' && t.name === name);
  assert.ok(found, `the port lists ${name}`);
  return found;
};

/** A call of the general tool `name` with `args`, and each request the app's fetch received for it, by method, path and body. */
async function asked(name: string, args: Record<string, unknown>) {
  const seen: { method: string; path: string; body: string }[] = [];
  const watching = {
    fetch: async (request: Request) => {
      const url = new URL(request.url);
      seen.push({
        method: request.method,
        path: url.pathname + url.search,
        body: request.method === 'GET' ? '' : await request.clone().text(),
      });
      return app().fetch(request);
    },
  };
  const from = new Request('http://127.0.0.1/mcp', { headers: { authorization: `Bearer ${personToken}` } });
  const result = await called(general(name), args, from, watching);
  return { result, seen };
}

/** The text a result carries. */
const textOf = (result: Awaited<ReturnType<typeof asked>>['result']) =>
  result.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');

test('get of runs with a name and no namespace reads the run by its store-wide name', async () => {
  const { seen } = await asked('get', { resource: 'runs', name: 'r-1' });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['GET', '/api/runs/r-1']],
  );
});

test("get of one run by its name sends the `keys` it is narrowed by to the run's own read", async () => {
  const { seen } = await asked('get', { resource: 'runs', name: 'r-1', keys: 'status.phase' });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['GET', '/api/runs/r-1?keys=status.phase']],
  );
});

test('REFUSED: `keys` on a list, and on a kind whose read takes none, answer an error, and ask the app nothing', async () => {
  for (const args of [{ resource: 'runs' }, { resource: 'cards', name: 'c-1' }]) {
    const { result, seen } = await asked('get', { ...args, keys: 'status.phase' });
    assert.equal(result.isError, true, args.resource);
    assert.ok(textOf(result).includes('keys'), 'it names the key');
    assert.deepEqual(seen, []);
  }
});

test('get of runs in a namespace with no name lists that namespace, a page of twenty, as a Table', async () => {
  const { result, seen } = await asked('get', { resource: 'runs', namespace: 'default' });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['GET', '/api/namespaces/default/runs?limit=20']],
  );
  assert.equal(result.isError, undefined);
  assert.ok(textOf(result).length > 0, 'a Table prints its lines, or says none were listed');
});

test('get of runs and of cards with no namespace lists outside a namespace first, as `nemia get` does; a kind with no such list reads default', async () => {
  const runs = await asked('get', { resource: 'runs' });
  const cards = await asked('get', { resource: 'cards', fieldSelector: 'status.inPlay=true' });
  const volumes = await asked('get', { resource: 'volumes' });
  assert.deepEqual(
    [runs, cards, volumes].map(({ seen }) => seen.map((r) => [r.method, r.path.split('?')[0]])),
    [[['GET', '/api/runs']], [['GET', '/api/cards']], [['GET', '/api/namespaces/default/volumes']]],
    'a list with no namespace asks the store-wide read first (general.ts scopesOf), default where the kind has none',
  );
});

test('get of runs across every namespace lists outside a namespace', async () => {
  const { seen } = await asked('get', { resource: 'runs', allNamespaces: true });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path.split('?')[0]]),
    [['GET', '/api/runs']],
  );
});

test('get of a definition kind across every namespace reads the store library: its list, and an item by its name', async () => {
  for (const plural of ['skills', 'agents', 'mcpservers', 'workflows']) {
    const list = await asked('get', { resource: plural, allNamespaces: true });
    assert.equal(list.seen[0]?.method, 'GET');
    assert.ok(list.seen[0]?.path.startsWith(`/api/${plural}?`), `${plural} lists the library at /api/${plural}`);
    const one = await asked('get', { resource: plural, allNamespaces: true, name: 'x' });
    assert.deepEqual(
      one.seen.map((r) => [r.method, r.path]),
      [['GET', `/api/${plural}/x`]],
    );
  }
});

test("get of a factory's library adds, of the factories, and of a namespace's agents with a repository, reads each one's own route", async () => {
  const adds = await asked('get', { resource: 'libraryadds', namespace: 'f' });
  assert.ok(adds.seen[0]?.path.startsWith('/api/namespaces/f/libraryadds'));
  const factories = await asked('get', { resource: 'factories' });
  assert.ok(factories.seen[0]?.path.startsWith('/api/factories'));
  const agents = await asked('get', { resource: 'agents', namespace: 'default', repo: '/some/repo' });
  assert.ok(agents.seen[0]?.path.startsWith('/api/namespaces/default/agents'));
  assert.ok(agents.seen[0]?.path.includes('repo=%2Fsome%2Frepo'));
});

test("apply of cards by a name writes the namespace's card with the call's other keys as the body", async () => {
  const { seen } = await asked('apply', { resource: 'cards', name: 'idea', spec: { title: 'A card' } });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path, JSON.parse(r.body)]),
    [['PUT', '/api/namespaces/default/cards/idea', { spec: { title: 'A card' } }]],
  );
});

test('delete of cards by a name, and label of runs, ask the routes of their kinds in default where no namespace is given', async () => {
  const dropped = await asked('delete', { resource: 'cards', name: 'idea' });
  assert.deepEqual(
    dropped.seen.map((r) => [r.method, r.path]),
    [['DELETE', '/api/namespaces/default/cards/idea']],
  );
  const labelled = await asked('label', { resource: 'runs', name: 'r-1', labels: ['team=core'] });
  assert.deepEqual(
    labelled.seen.map((r) => [r.method, r.path, JSON.parse(r.body)]),
    [['POST', '/api/namespaces/default/runs/r-1/labels', { labels: ['team=core'] }]],
  );
});

test('copy of skills by a name copies the library skill, outside a namespace', async () => {
  const { seen } = await asked('copy', { resource: 'skills', name: 'grilling' });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['POST', '/api/skills/grilling/copy']],
  );
});

test('apply of factories, volumes and subscriptions asks the PUT of the kind, the one that makes or rewrites it', async () => {
  const factory = await asked('apply', { resource: 'factories', name: 'acme', spec: {} });
  const volume = await asked('apply', { resource: 'volumes', name: 'notes', namespace: 'acme', spec: { path: '/srv/notes' } });
  const subscription = await asked('apply', { resource: 'subscriptions', name: 'mine', spec: {} });
  assert.deepEqual(
    [factory, volume, subscription].map((a) => a.seen.map((r) => [r.method, r.path])),
    [[['PUT', '/api/factories/acme']], [['PUT', '/api/namespaces/acme/volumes/notes']], [['PUT', '/api/subscriptions/mine']]],
  );
});

test('apply with dryRun: true sends the endpoint its dryRun=All and keeps the key out of the body', async () => {
  const { seen } = await asked('apply', { resource: 'hires', namespace: 'a', name: 'step', agent: 'x', dryRun: true });
  assert.deepEqual(
    seen.map((r) => [r.method, new URL(r.path, 'http://x').pathname, new URL(r.path, 'http://x').searchParams.get('dryRun')]),
    [['PUT', '/api/namespaces/a/hires/step', 'All']],
  );
  assert.ok(seen.every((r) => !r.body.includes('dryRun')));
});

test('REFUSED: apply with dryRun on an endpoint that takes none, or that is no boolean, is answered an error and asks the app nothing', async () => {
  const none = await asked('apply', { resource: 'catalogs', name: 'c', dryRun: true });
  assert.equal(none.result.isError, true);
  assert.deepEqual(none.seen, []);
  const text = await asked('apply', { resource: 'hires', namespace: 'a', name: 'step', agent: 'x', dryRun: 'yes' });
  assert.equal(text.result.isError, true);
  assert.deepEqual(text.seen, []);
});

test("apply of a workflow in a factory's namespace asks the PUT of the namespace's workflow, which saves a factory's own", async () => {
  const { seen } = await asked('apply', {
    resource: 'workflows',
    name: 'dev',
    namespace: 'acme',
    spec: { nodes: [{ name: 'plan', file: '---\nkind: step\n---\nPlan.\n' }] },
  });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['PUT', '/api/namespaces/acme/workflows/dev']],
  );
});

test('copy of agents copies the library agent at its item route, outside a namespace', async () => {
  const { seen } = await asked('copy', { resource: 'agents', name: 'scribe' });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['POST', '/api/agents/scribe/copy']],
  );
});

test('delete of runs passes whole and deleteBranches through to the run', async () => {
  const { seen } = await asked('delete', { resource: 'runs', name: 'r-1', namespace: 'default', whole: true, deleteBranches: true });
  const [request] = seen;
  assert.equal(request?.method, 'DELETE');
  assert.ok(request?.path.startsWith('/api/namespaces/default/runs/r-1'), request?.path);
  assert.ok(request?.path.includes('whole=true') && request.path.includes('deleteBranches=true'), request?.path);
});

test('REFUSED: an unknown resource, a verb the kind lacks and a call with no name answer an error, and ask the app nothing', async () => {
  const unknown = await asked('get', { resource: 'widgets' });
  assert.equal(unknown.result.isError, true);
  assert.ok(textOf(unknown.result).includes('explain'), 'it names explain');
  assert.deepEqual(unknown.seen, []);
  const lacks = await asked('copy', { resource: 'runs', name: 'r-1' });
  assert.equal(lacks.result.isError, true);
  assert.deepEqual(lacks.seen, []);
  const nameless = await asked('delete', { resource: 'cards' });
  assert.equal(nameless.result.isError, true);
  assert.ok(textOf(nameless.result).includes('name'), 'it names the missing key');
  assert.deepEqual(nameless.seen, []);
});
