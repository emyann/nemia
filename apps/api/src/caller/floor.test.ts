/**
 * The judgement of an agent's call, on the api's own routes (`floorHandled`, objects/answer-bound.ts): the roles first, where a command
 * the person keeps (asked of them first, or out of an agent's reach) is refused 403 `ungranted` unless a role grants it, at every access
 * mode; then the floor. A token the person minted for the agent `operator` reaches a read, and is refused 403 with the floor's reason
 * whatever reaches past it — an approval at a gate no rule the person confirmed lets through (the step still waits), a write above the
 * token's narrowing, a write in a factory below the level a call needs — while a rule the person confirmed lets the approval through. A
 * session's call into its own factory needs no level, and a session whose harness asks the person (`asks`) is left the gate rule. Statuses
 * and reasons are asserted, never a sentence.
 *
 * A tool call on the MCP port reaches the same endpoint through the app's `fetch`, and is refused the same way.
 *
 * Over the harness's store and the app's engine: the run planted as its files, the store's level and the person's list written where
 * `nemia level` and `nemia policy confirm` write them, the tokens minted through the package's `TokenDoor`.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Api } from 'objects';
import { heldBy, requestClassOf, RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { app } from '../app.ts';
import { floorEntryOf } from './floor.ts';
import { approvalKey, plantRecord, recordText, runKey, markerText } from 'agent-orchestrator/testing';

const T0 = Date.parse('2026-10-02T09:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** A token the person minted for `operator`, bound to `factory` (null: store-wide) and narrowed to `narrowed`, named `name`. */
const agentToken = (name: string, factory: string | null, narrowed: 'read' | 'act' | null) =>
  Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).persons.mint(name, { kind: 'agent', agent: 'operator', factory, narrowed });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );

const STORE_WIDE = agentToken('floor-ops', null, null);
const READ_ONLY = agentToken('floor-reader', null, 'read');

/**
 * A live session of `implementer` in the factory `default`, as the store mints one for a try: its task planted filed and unsettled, so its
 * token reads live. `asks` says its harness asks the person before each call.
 */
const sessionToken = (task: string, asks: boolean) => {
  write(
    path.join(root, 'engine', 'tasks', `${task}.jsonl`),
    [
      { kind: 'filed', at: at(0), brief: 'Do it.', cwd: '/code/app', maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at: at(1), attempt: 1 },
      { kind: 'spawned', at: at(1), attempt: 1 },
    ]
      .map((line) => `${JSON.stringify(line)}\n`)
      .join(''),
  );
  return Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent: 'implementer',
        holds: 'agent',
        asks,
        factory: 'default',
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
};

/** The agent `implementer` bound to the built-in ClusterRole `edit`, as the person's binding writes it. */
const bindImplementerToEdit = () =>
  Effect.runSync(
    Effect.gen(function* () {
      yield* (yield* RoleDoor).clusterBindings.write({
        namespace: null,
        name: 'implementer-edits',
        since: at(0),
        spec: { roleRef: { kind: 'ClusterRole', name: 'edit' }, subjects: [{ kind: 'Agent', name: 'implementer' }] },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );

/** A run of `plan → implement`, started `--gate plan`, whose plan signed off: it waits at its gate. */
const gatedRun = (id: string) => {
  plantRecord(
    root,
    runKey(id),
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Parse the --flag option',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      workflow: [
        { name: 'plan', after: [], body: 'Plan it.' },
        { name: 'implement', after: ['plan'], body: 'Implement it.' },
      ],
      steps: { plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` }, implement: { taskId: null } },
      gates: ['plan'],
    }),
  );
  const closeout = { outcome: 'done', summary: 'Done.', needs: null, artifacts: [] };
  write(
    path.join(root, 'engine', 'tasks', `${id}-plan.jsonl`),
    [
      { kind: 'filed', at: at(0), brief: 'Do it.', cwd: '/code/app', maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at: at(1), attempt: 1 },
      { kind: 'spawned', at: at(1), attempt: 1 },
      { kind: 'ended', at: at(9), attempt: 1, sessionId: `ae/${id}-plan/1`, observed: 'done', reason: 'harness', closeout },
      { kind: 'settled', at: at(9), outcome: 'succeeded' },
    ]
      .map((line) => `${JSON.stringify(line)}\n`)
      .join(''),
  );
};

/** The store at `auto`, as `nemia level auto` writes it. */
const storeAtAuto = () => write(path.join(root, 'nemia', 'level.json'), JSON.stringify({ level: 'auto', since: at(0) }));

/** The person's confirmed list for `operator`, as `nemia policy confirm` writes it: `rules`, which replace the builtin rule. */
const confirmed = (rules: object[]) => write(path.join(root, 'auto', 'operator.json'), JSON.stringify({ since: at(0), rules }));

/** What the board sends, with `token` as the bearer: JSON, same-origin. */
const headersOf = (token: string) => ({
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
  authorization: `Bearer ${token}`,
});

const post = (url: string, body: unknown, token: string) =>
  app.request(url, { method: 'POST', headers: headersOf(token), body: JSON.stringify(body) });

/** The status and the refusal word of `res`. */
const refusalOf = async (res: Response) => [
  res.status,
  res.status === 403 ? ((await res.json()) as { reason?: string }).reason : undefined,
];

test('REFUSED 403 waits-on-person: an approval at a gate in a store at auto that no rule the person confirmed lets through; the step still waits', async () => {
  storeAtAuto();
  confirmed([]);
  gatedRun('r-floor-waits');
  const res = await post('/api/namespaces/default/runs/r-floor-waits/steps/plan/approve', { message: 'Go.' }, STORE_WIDE);
  assert.deepEqual(await refusalOf(res), [403, 'waits-on-person']);
  assert.equal(
    recordText(root, approvalKey('r-floor-waits', 'plan', 1)) !== undefined,
    false,
    'no approval was written: the step still waits',
  );
});

test('a rule the person confirmed for the agent lets the same approval through, and it is written', async () => {
  storeAtAuto();
  confirmed([{ id: 'plans', answer: 'approve', steps: ['plan'], when: [], from: 'proposed' }]);
  gatedRun('r-floor-ruled');
  const res = await post('/api/namespaces/default/runs/r-floor-ruled/steps/plan/approve', { message: 'Go.' }, STORE_WIDE);
  assert.equal(res.status, 202);
  assert.equal(recordText(root, approvalKey('r-floor-ruled', 'plan', 1)) !== undefined, true);
});

test('REFUSED 403 ungranted: a command out of an agent’s reach (a token’s mint) is held, and no role grants it', async () => {
  const res = await post('/api/tokens', { name: 'minted-by-an-agent' }, STORE_WIDE);
  assert.deepEqual(await refusalOf(res), [403, 'ungranted']);
});

test('REFUSED 403 narrowed: a token narrowed to read, asking a retry', async () => {
  storeAtAuto();
  gatedRun('r-floor-narrowed');
  const res = await post('/api/namespaces/default/runs/r-floor-narrowed/steps/plan/retry', { mode: 'continue' }, READ_ONLY);
  assert.deepEqual(await refusalOf(res), [403, 'narrowed']);
});

test('REFUSED 403 narrowed: the daemon part of GET /api/daemon, by default or asked; its quota, ceilings and passes parts are reads', async () => {
  const get = (url: string, token: string) => app.request(url, { headers: { authorization: `Bearer ${token}` } });
  for (const url of ['/api/daemon', '/api/daemon?include=daemon', '/api/daemon?include=,', '/api/daemon?include=%20daemon'])
    assert.deepEqual(await refusalOf(await get(url, READ_ONLY)), [403, 'narrowed'], url);
  for (const url of ['/api/daemon?include=quota', '/api/daemon?include=passes', '/api/daemon?include=quota,ceilings,passes'])
    assert.notEqual((await get(url, READ_ONLY)).status, 403, url);
});

test('the roles read a dry run: an upgrade or an adopt with ?dryRun=All is not held, and without it the person keeps it', async () => {
  for (const verb of ['upgrade', 'adopt']) {
    const url = `/api/factories/a/${verb}`;
    assert.deepEqual(await refusalOf(await post(url, {}, STORE_WIDE)), [403, 'ungranted'], verb);
    assert.notEqual((await post(`${url}?dryRun=All`, {}, STORE_WIDE)).status, 403, `${verb} as a dry run`);
  }
});

test('a read is answered to an agent’s token, narrowed or not', async () => {
  for (const token of [STORE_WIDE, READ_ONLY]) {
    const res = await app.request('/api/runs', { headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.status, 200);
  }
});

test('REFUSED 403 narrowed on the MCP port: a tool call reaches its endpoint through the app, so the floor refuses it the same way', async () => {
  const client = new Client({ name: 'floor-test', version: '0.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch: async (url: string | URL, init?: RequestInit) => app.request(url, init),
      requestInit: { headers: { authorization: `Bearer ${READ_ONLY}` } },
    }),
  );
  const result = await client.callTool({ name: 'hold', arguments: { namespace: 'default', name: 'r-floor-port', why: 'by the port' } });
  assert.equal(result.isError, true);
  assert.equal((result.structuredContent as { reason?: string } | undefined)?.reason, 'narrowed');
  assert.equal(markerText(root, 'r-floor-port', 'hold') !== undefined, false, 'nothing is held');
  await client.close();
});

describe('a session is judged as every agent is: roles first, then the floor', () => {
  test('a held call (a run deleted) is refused 403 ungranted without a role, and a binding to edit lets it through the roles', async () => {
    gatedRun('r-floor-held');
    const session = sessionToken('t-floor-held', false);
    const url = '/api/namespaces/default/runs/r-floor-held';
    const asked = () => app.request(url, { method: 'DELETE', headers: headersOf(session) });
    assert.deepEqual(await refusalOf(await asked()), [403, 'ungranted']);
    assert.equal(recordText(root, runKey('r-floor-held')) !== undefined, true, 'the run is still there');
    bindImplementerToEdit();
    assert.notDeepEqual(await refusalOf(await asked()), [403, 'ungranted']);
  });

  test('a session’s write into its own factory meets no level, where a store-wide token’s is refused below-level', async () => {
    write(path.join(root, 'nemia', 'level.json'), JSON.stringify({ level: 'manual', since: at(0) }));
    gatedRun('r-floor-level');
    const url = '/api/namespaces/default/runs/r-floor-level/steps/plan/retry';
    assert.deepEqual(await refusalOf(await post(url, { mode: 'continue' }, STORE_WIDE)), [403, 'below-level']);
    const [status, reason] = await refusalOf(await post(url, { mode: 'continue' }, sessionToken('t-floor-level', false)));
    assert.notEqual(reason, 'below-level', String(status));
  });

  test('the gate rule holds for a session, and is left to a harness that asks the person', async () => {
    storeAtAuto();
    confirmed([]);
    gatedRun('r-floor-gate');
    const url = '/api/namespaces/default/runs/r-floor-gate/steps/plan/approve';
    assert.deepEqual(await refusalOf(await post(url, { message: 'Go.' }, sessionToken('t-floor-gate', false))), [403, 'waits-on-person']);
    const asks = await refusalOf(await post(url, { message: 'Go.' }, sessionToken('t-floor-asks', true)));
    assert.notEqual(asks[1], 'waits-on-person');
  });
});

describe('floorEntryOf: an endpoint is the entry that links it; one no entry links is a read for a GET, an act for a chat send, and out of reach otherwise', () => {
  for (const [endpoint, method, name, cls] of [
    ['runs.approve', 'POST', 'approve', 'answer'],
    ['tokens.mint', 'POST', 'token add', 'none'],
    ['runs.record', 'GET', 'record', 'read'],
    ['runs.condition', 'PUT', 'condition', 'act'],
    ['steps.step', 'GET', 'step', 'read'],
    ['steps.file', 'GET', 'step file', 'read'],
    ['server.server', 'GET', 'server', 'read'],
    ['server.daemon', 'GET', 'daemon', 'act'],
    ['server.paused', 'GET', 'paused', 'read'],
    ['runs.listAll', 'GET', 'get', 'read'],
    ['runs.show', 'GET', 'get', 'read'],
    ['cards.listAll', 'GET', 'get', 'read'],
    ['schedules.list', 'GET', 'get', 'read'],
    ['factories.listAll', 'GET', 'get', 'read'],
    ['skills.listLibrary', 'GET', 'get', 'read'],
    ['agents.listLibrary', 'GET', 'get', 'read'],
    ['mcpservers.listLibrary', 'GET', 'get', 'read'],
    ['workflows.listLibrary', 'GET', 'get', 'read'],
    ['skills.getLibrary', 'GET', 'get', 'read'],
    ['agents.getLibrary', 'GET', 'get', 'read'],
    ['mcpservers.getLibrary', 'GET', 'get', 'read'],
    ['workflows.getLibrary', 'GET', 'get', 'read'],
    ['libraryadds.list', 'GET', 'get', 'read'],
    ['agents.list', 'GET', 'get', 'read'],
    ['skills.list', 'GET', 'get', 'read'],
    ['server.capabilities', 'GET', 'capabilities', 'read'],
    ['nemia.memory', 'GET', 'memory', 'read'],
    ['server.health', 'GET', 'server.health', 'read'],
    ['session.signIn', 'POST', 'session.signIn', 'none'],
    ['nemia.chatSend', 'POST', 'nemia.chatSend', 'act'],
    ['runs.labels', 'POST', 'label', 'act'],
    ['cards.labels', 'POST', 'label', 'act'],
    ['skills.copyLibrary', 'POST', 'copy', 'act'],
    ['cards.update', 'PUT', 'apply', 'act'],
    ['cards.delete', 'DELETE', 'delete', 'ask'],
    ['subscriptions.unsubscribe', 'DELETE', 'delete', 'act'],
    ['subscriptions.put', 'PUT', 'apply', 'act'],
    ['agents.replaceLibrary', 'PUT', 'apply', 'act'],
    ['skills.replaceLibrary', 'PUT', 'apply', 'act'],
    ['workflows.replaceLibrary', 'PUT', 'apply', 'act'],
    ['agents.copyLibrary', 'POST', 'copy', 'act'],
    ['factories.put', 'PUT', 'apply', 'ask'],
    ['volumes.put', 'PUT', 'apply', 'ask'],
    ['hires.put', 'PUT', 'apply', 'ask'],
    ['schedules.put', 'PUT', 'apply', 'ask'],
    ['mcpservers.delete', 'DELETE', 'delete', 'ask'],
    ['runs.delete', 'DELETE', 'delete', 'ask'],
  ] as const)
    test(`${method} ${endpoint}`, () => {
      const entry = floorEntryOf(endpoint, { method });
      assert.deepEqual([entry.name, entry.class], [name, cls]);
    });
});

describe('floorEntryOf: a write that reads under its dry-run flag is a read where the request says dryRun=All, and asked otherwise', () => {
  for (const endpoint of ['factories.upgrade', 'factories.adopt'])
    for (const [query, cls] of [
      [{ dryRun: 'All' }, 'read'],
      [{}, 'ask'],
      [{ dryRun: 'all' }, 'ask'],
    ] as const)
      test(`POST ${endpoint} ${JSON.stringify(query)} is ${cls}`, () => {
        const request = { method: 'POST', query };
        assert.equal(requestClassOf(floorEntryOf(endpoint, request), request), cls);
      });
  test('POST factories.create is asked, with or without a template', () => {
    const request = { method: 'POST', query: {} };
    assert.equal(requestClassOf(floorEntryOf('factories.create', request), request), 'ask');
  });
});

test("a get of a factory's words is the entry `factory words`, a read", () => {
  const request = { method: 'GET' };
  const entry = floorEntryOf('factories.words', request);
  assert.deepEqual([entry.name, requestClassOf(entry, request)], ['factory words', 'read']);
});

describe("floorEntryOf: a put of a factory's words is judged by its body: its rules and instruction are out of reach, where the instruction is kept is asked", () => {
  for (const [payload, cls] of [
    [{ rules: 'x' }, 'none'],
    [{ rules: null }, 'none'],
    [{ instruction: 'x' }, 'none'],
    [{ instruction: null }, 'none'],
    [{ place: { store: true }, rules: 'x' }, 'none'],
    [{ place: { path: 'NEMIA.md' } }, 'ask'],
    [{ place: { store: true } }, 'ask'],
    [{ place: null }, 'ask'],
  ] as const)
    test(`PUT factories.putWords ${JSON.stringify(payload)} is ${cls}`, () => {
      const request = { method: 'PUT', payload };
      assert.equal(requestClassOf(floorEntryOf('factories.putWords', request), request), cls);
    });
});

describe("floorEntryOf: an agent's custom instructions (Nemia's too) are `agents custom`: the read a read, a write or a clear asked", () => {
  for (const [endpoint, method, payload, cls] of [
    ['agents.instructions', 'GET', undefined, 'read'],
    ['agents.putInstructions', 'PUT', { words: 'x' }, 'ask'],
    ['agents.putInstructions', 'PUT', { words: null }, 'ask'],
  ] as const)
    test(`${method} ${endpoint} ${JSON.stringify(payload)} is ${cls}`, () => {
      const request = { method, query: {}, payload };
      const entry = floorEntryOf(endpoint, request);
      assert.deepEqual([entry.name, requestClassOf(entry, request)], ['agents custom', cls]);
    });
});

describe('floorEntryOf: GET /api/daemon is judged by the parts it asks, as the reads it folded were', () => {
  for (const [include, cls] of [
    [undefined, 'act'],
    ['daemon', 'act'],
    ['daemon,quota', 'act'],
    [',', 'act'],
    [' daemon', 'act'],
    [' quota , passes', 'read'],
    ['quota', 'read'],
    ['ceilings', 'read'],
    ['passes', 'read'],
    ['quota,ceilings,passes', 'read'],
  ] as const)
    test(`include=${include ?? '(none)'} is ${cls}`, () => {
      assert.equal(floorEntryOf('server.daemon', { method: 'GET', query: include === undefined ? {} : { include } }).class, cls);
    });
});

describe('the endpoints a session is refused unless a role grants them: every non-GET endpoint classed ask or none, pinned so a newly held one shows in review', () => {
  test('the held set', () => {
    const groups = Api.groups as Readonly<Record<string, { readonly endpoints: Readonly<Record<string, { readonly method: string }>> }>>;
    const held = Object.entries(groups)
      .flatMap(([group, { endpoints }]) =>
        Object.entries(endpoints).flatMap(([name, { method }]) => {
          const request = { method, query: {} };
          return method !== 'GET' && heldBy(requestClassOf(floorEntryOf(`${group}.${name}`, request), request))
            ? [`${method} ${group}.${name}`]
            : [];
        }),
      )
      .sort();
    assert.deepEqual(held, [
      'DELETE agents.delete',
      'DELETE agents.deleteLibrary',
      'DELETE cards.delete',
      'DELETE clusterrolebindings.delete',
      'DELETE clusterroles.delete',
      'DELETE factories.delete',
      'DELETE hires.delete',
      'DELETE libraryadds.delete',
      'DELETE mcpservers.delete',
      'DELETE mcpservers.deleteLibrary',
      'DELETE mcpservers.signOut',
      'DELETE nemia.dropRule',
      'DELETE rolebindings.delete',
      'DELETE roles.delete',
      'DELETE runs.delete',
      'DELETE schedules.delete',
      'DELETE session.signOut',
      'DELETE skills.deleteLibrary',
      'DELETE tokens.retire',
      'DELETE triggers.delete',
      'DELETE volumes.delete',
      'DELETE workflows.delete',
      'DELETE workflows.deleteLibrary',
      'POST agents.create',
      'POST agents.read',
      'POST factories.adopt',
      'POST factories.create',
      'POST factories.import',
      'POST factories.resolve',
      'POST factories.trust',
      'POST factories.upgrade',
      'POST files.upload',
      'POST folders.make',
      'POST folders.repository',
      'POST links.claim',
      'POST links.mint',
      'POST mcpservers.signIn',
      'POST mcpservers.signInCallback',
      'POST nemia.chatAnswer',
      'POST nemia.chatRead',
      'POST nemia.chatStop',
      'POST pairings.approve',
      'POST pairings.ask',
      'POST pairings.claim',
      'POST proposals.approve',
      'POST proposals.decline',
      'POST readiness.fix',
      'POST readiness.turn',
      'POST runs.cancel',
      'POST runs.prune',
      'POST session.signIn',
      'POST skills.create',
      'POST skills.read',
      'POST tokens.mint',
      'POST upgrades.start',
      'POST workflows.create',
      'POST workflows.read',
      'PUT agents.putInstructions',
      'PUT agents.replace',
      'PUT clusterrolebindings.put',
      'PUT clusterroles.put',
      'PUT factories.put',
      'PUT factories.putWords',
      'PUT factories.setAccess',
      'PUT hires.put',
      'PUT libraryadds.put',
      'PUT mcpservers.put',
      'PUT mcpservers.putLibrary',
      'PUT nemia.confirmRule',
      'PUT nemia.setLevel',
      'PUT rolebindings.put',
      'PUT roles.put',
      'PUT schedules.put',
      'PUT server.setPauseTimeout',
      'PUT skills.replace',
      'PUT triggers.put',
      'PUT volumes.put',
      'PUT workflows.replace',
    ]);
  });
});
