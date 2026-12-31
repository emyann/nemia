/**
 * The general tools of the port that make one request (`get`, `delete`, `label`, `copy`; `apply` is apply.test.ts's), one test for each
 * wiring of a call into the endpoint found for its kind at call time: the request the app's own fetch received, by method and path,
 * through a watching spy that hands each on to the app. The rule that finds the endpoint is proved by `objects`' contract
 * (`kind-route.contract.ts`), not restated here. And the installs, each a tool of its own, one call each on an app that only answers:
 * the endpoint it reaches, with the keys it was given in the path and the body.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { addFactory, factoryDeletionsOnce, keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { CLI_VERBS, EngineService, runStatusesPassed, TABLE, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { Api } from 'objects';
import { askedOver, textOf } from '../../test/general-call.ts';
import { appOver, eachTest, engineFor, runOver } from '../../test/placed.ts';
import { called } from './port.ts';
import { ANSWER_BOUND, ANSWER_PART_KEY } from './bound.ts';
import { portTools } from './tools.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const runWith = runOver(() => stand().layer);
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

test('get of one factory by its name sends the `include` it asks to that read, and the settings answer beside it', async () => {
  const { result, seen } = await asked('get', { resource: 'factories', name: 'default', include: 'settings' });
  assert.deepEqual(
    seen.map((r) => [r.method, r.path]),
    [['GET', '/api/factories/default?include=settings']],
  );
  assert.equal(result.isError, undefined);
  assert.ok(textOf(result).includes('savesApproved'), 'the settings are in the answer');
});

test('REFUSED: `include` on a list, and on a kind whose read takes none, answer an error, and ask the app nothing', async () => {
  for (const args of [{ resource: 'factories' }, { resource: 'runs', name: 'r-1' }]) {
    const { result, seen } = await asked('get', { ...args, include: 'settings' });
    assert.equal(result.isError, true, args.resource);
    assert.ok(textOf(result).includes('include'), 'it names the key');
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

test('get of places, listed and one by its name, reads the store-wide routes and answers the place, as `nemia get places` does', async () => {
  const list = await asked('get', { resource: 'places' });
  const one = await asked('get', { resource: 'places', name: 'test' });
  assert.deepEqual(
    [list, one].map(({ seen }) => seen.map((r) => [r.method, r.path.split('?')[0]])),
    [[['GET', '/api/places']], [['GET', '/api/places/test']]],
  );
  for (const { result } of [list, one]) {
    assert.equal(result.isError, undefined);
    assert.ok(textOf(result).includes('builtin'), 'the answer holds the place, with its origin');
  }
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

test('delete of a run and of a factory sends what becomes of the files, and of a factory whether its runs are cancelled', async () => {
  const sent = async (args: Record<string, unknown>) => (await asked('delete', args)).seen.map((r) => [r.method, r.path]);
  assert.deepEqual(await sent({ resource: 'runs', name: 'r-1', namespace: 'default', products: 'keep' }), [
    ['DELETE', '/api/namespaces/default/runs/r-1?whole=true&products=keep'],
  ]);
  assert.deepEqual(await sent({ resource: 'factories', name: 'mill' }), [['DELETE', '/api/factories/mill']]);
  assert.deepEqual(await sent({ resource: 'factories', name: 'mill', products: 'delete', cancelRuns: true }), [
    ['DELETE', '/api/factories/mill?products=delete&cancelRuns=true'],
  ]);
});

test('REFUSED: a branch switch on a card, forceUnmerged alone, and one that is no boolean ask the app nothing', async () => {
  for (const args of [
    { resource: 'cards', name: 'idea', deleteBranches: true },
    { resource: 'runs', name: 'r-1', forceUnmerged: true },
    { resource: 'runs', name: 'r-1', deleteBranches: 'true' },
    { resource: 'runs', name: 'r-1', cancelRuns: true },
    { resource: 'runs', name: 'r-1', products: 'some' },
    { resource: 'cards', name: 'idea', products: 'keep' },
    { resource: 'factories', name: 'mill', deleteBranches: true },
  ]) {
    const { result, seen } = await asked('delete', args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.deepEqual(seen, []);
  }
});

test('delete of a factory asked again answers how far it is, and an error once it is over', async () => {
  addFactory({ name: 'going', volumes: [] });
  const unfinished = {
    id: 'r-going',
    brief: 'Press.',
    factory: 'going',
    place: { kind: 'folder' },
    workspace: path.join(root, 'runs', 'r-going', 'work'),
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-12-30T10:00:00.000Z',
    stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
    steps: { write: { taskId: null } },
  };
  plantRun(root, 'r-going', JSON.stringify(unfinished));
  const again = async () => (await asked('delete', { resource: 'factories', name: 'going', cancelRuns: true })).result;
  for (const _ of [1, 2]) assert.ok(textOf(await again()).includes('removing'));
  const pass = Effect.andThen(Effect.flatMap(EngineService, runStatusesPassed), factoryDeletionsOnce());
  await runWith(engineFor(standIn()), Effect.andThen(factoryDeletionsOnce(), pass));
  assert.equal((await again()).isError, true);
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

/** Each install's tool, a call of it, and the request that call makes: its path and its body. */
const INSTALLS = [
  [
    'skills_add',
    { source: 'acme/skills', skill: 'tidy', dryRun: true },
    '/api/skills/install',
    { source: 'acme/skills', skill: 'tidy', dryRun: true },
  ],
  ['skills_update', { name: 'tidy', discardEdits: true }, '/api/skills/tidy/update', { discardEdits: true }],
  ['catalogs_add', { source: 'acme/market', trust: 'trusted' }, '/api/catalogs', { source: 'acme/market', trust: 'trusted' }],
  ['catalogs_update', { name: 'market' }, '/api/catalogs/market/update', {}],
  ['plugins_add', { name: 'market', plugin: 'alpha' }, '/api/catalogs/market/install', { plugin: 'alpha' }],
  ['plugins_update', { name: 'market', plugin: 'alpha', dryRun: true }, '/api/catalogs/market/plugins/alpha/update', { dryRun: true }],
] as const;

test('each install is a POST of its own endpoint, the catalog and the name in its path and the rest in its body', async () => {
  for (const [name, args, url, body] of INSTALLS) {
    const tool = portTools(TABLE, CLI_VERBS, Api).find((t) => t.name === name);
    assert.ok(tool, `the port lists ${name}`);
    const seen: unknown[] = [];
    const answers = {
      fetch: async (request: Request) => {
        const text = await request.text();
        seen.push([request.method, new URL(request.url).pathname, text === '' ? {} : JSON.parse(text)]);
        return Response.json({});
      },
    };
    await called(tool, args, new Request('http://127.0.0.1/mcp'), answers);
    assert.deepEqual(seen, [['POST', url, body]], name);
  }
});

test("an install's dry run, said in its body, answers a long plan in parts, and the install itself does not", async () => {
  const tool = portTools(TABLE, CLI_VERBS, Api).find((t) => t.name === 'skills_add');
  assert.ok(tool);
  const answers = { fetch: async () => Response.json({ kept: Array.from({ length: ANSWER_BOUND }, (_, i) => `file-${i}`) }) };
  const inParts = async (args: Record<string, unknown>) => {
    const result = await called(tool, { source: 'acme/skills', ...args }, new Request('http://127.0.0.1/mcp'), answers);
    return textOf(result).includes(ANSWER_PART_KEY);
  };
  assert.deepEqual([await inParts({ dryRun: true }), await inParts({ dryRun: false }), await inParts({})], [true, false, false]);
});
