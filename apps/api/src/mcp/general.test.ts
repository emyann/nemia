/**
 * The general tools of the port that make one request (`get`, `delete`, `label`, `copy`; `apply` is apply.test.ts's), one test for each
 * wiring of a call into the endpoint found for its kind at call time: the request the app's own fetch received, by method and path,
 * through a watching spy that hands each on to the app. The rule that finds the endpoint is proved by `objects`' contract
 * (`kind-route.contract.ts`), not restated here.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { askedOver, textOf } from '../../test/general-call.ts';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

/** A token of the person's, minted for this file through the package's token door. */
const personToken = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).standing.mint('general-laptop', 'owner', 'owner');
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

/** A call of a general tool with that token, and the requests it made of the app. */
const asked = askedOver(app, personToken);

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

test('copy of agents copies the library agent at its item route, outside a namespace', async () => {
  const { seen } = await asked('copy', { resource: 'agents', name: 'scribe' });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['POST', '/api/agents/scribe/copy']],
  );
});

test('delete of a run sends whole, and each branch switch where it is given true', async () => {
  const query = async (args: Record<string, unknown>) => {
    const { seen } = await asked('delete', { resource: 'runs', name: 'r-1', namespace: 'default', ...args });
    return seen.map((r) => [r.method, r.path.split('?')[0], new URL(r.path, 'http://x').search]);
  };
  const run = '/api/namespaces/default/runs/r-1';
  assert.deepEqual(await query({}), [['DELETE', run, '?whole=true']]);
  assert.deepEqual(await query({ deleteBranches: true, forceUnmerged: false }), [['DELETE', run, '?whole=true&deleteBranches=true']]);
  assert.deepEqual(await query({ deleteBranches: true, forceUnmerged: true }), [
    ['DELETE', run, '?whole=true&deleteBranches=true&forceUnmerged=true'],
  ]);
});

test('REFUSED: a branch switch on a card, forceUnmerged alone, and one that is no boolean ask the app nothing', async () => {
  for (const args of [
    { resource: 'cards', name: 'idea', deleteBranches: true },
    { resource: 'runs', name: 'r-1', forceUnmerged: true },
    { resource: 'runs', name: 'r-1', deleteBranches: 'true' },
  ]) {
    const { result, seen } = await asked('delete', args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.deepEqual(seen, []);
  }
});

test('get of cards sends search and orderBy; of runs, and of one card, either is refused and the app is asked nothing', async () => {
  const cards = await asked('get', { resource: 'cards', search: 'cache', orderBy: 'metadata.creationTimestamp' });
  const query = new URL(cards.seen[0]?.path ?? '', 'http://x').searchParams;
  assert.deepEqual([query.get('search'), query.get('orderBy'), cards.result.isError], ['cache', 'metadata.creationTimestamp', undefined]);
  for (const args of [
    { resource: 'runs', search: 'cache' },
    { resource: 'runs', orderBy: 'metadata.creationTimestamp' },
    { resource: 'cards', name: 'idea', search: 'cache' },
  ]) {
    const { result, seen } = await asked('get', args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.deepEqual(seen, []);
  }
});

test('copy of an agent sends its file and keep in the body', async () => {
  const { seen } = await asked('copy', { resource: 'agents', name: 'scribe', file: '/srv/agents/scribe.md', keep: true });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path, JSON.parse(r.body)]),
    [['POST', '/api/agents/scribe/copy', { file: '/srv/agents/scribe.md', keep: true }]],
  );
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
