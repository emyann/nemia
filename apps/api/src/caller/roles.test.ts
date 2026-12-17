/**
 * The judgement of a call on the api's own routes (`roleHandled`, objects/answer-bound.ts): the roles alone decide. A command the person
 * keeps (asked of them first, or out of an agent's reach) is refused 403 `ungranted` unless a role grants it, at every access mode; an
 * answer to what waits on a person (`runs/approve`, `runs/retry`) is granted by `admin` and not by `edit`; a session's write into a
 * factory other than its own is refused unless a role grants it, though the factory's mode only records. Statuses and reasons are
 * asserted, never a sentence.
 *
 * A tool call on the MCP port reaches the same endpoint through the app's `fetch`, and is refused the same way.
 *
 * Over the harness's store and the app's engine: the run planted as its files, the tokens minted through the package's `TokenDoor`.
 */
import { causeOf, root, userToken } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { app } from '../app.ts';
import { approvalAsk, askText, keepSteps, markerText, plantRun, runText, taskJournalWritten } from 'agent-orchestrator/testing';

const T0 = Date.parse('2026-10-02T09:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
/** A token the person minted for the user `user`, holding the ClusterRole `role`, named `name`. */
const agentToken = (name: string, role = 'edit', user = name) => userToken(name, user, role);

const EDITOR = agentToken('roles-ops', 'edit', 'operator');
const ADMIN = agentToken('roles-admin', 'admin', 'chief');
const VIEWER = agentToken('roles-viewer', 'view');

/**
 * A live session of `implementer` in the factory `factory`, as the store mints one for a try: its task planted filed and unsettled, so its
 * token reads live.
 */
const sessionToken = (task: string, factory = 'default') => {
  taskJournalWritten(
    root,
    task,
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
        asks: false,
        factory,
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
  plantRun(
    root,
    id,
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
      stepsFiles: keepSteps(root, [
        { name: 'plan', after: [], body: 'Plan it.' },
        { name: 'implement', after: ['plan'], body: 'Implement it.' },
      ]),
      steps: { plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` }, implement: { taskId: null } },
      gates: ['plan'],
    }),
  );
  const closeout = { outcome: 'done', summary: 'Done.', needs: null, artifacts: [] };
  taskJournalWritten(
    root,
    `${id}-plan`,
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

/** A PUT of `body` to `url`, bearing `token`. */
const put = (url: string, body: unknown, token: string) =>
  app.request(url, { method: 'PUT', headers: headersOf(token), body: JSON.stringify(body) });

/** The status and the refusal word of `res`. */
const refusalOf = async (res: Response) => [
  res.status,
  res.status === 403
    ? ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.reason
    : undefined,
];

test('REFUSED 403 ungranted: an approval at a gate by a token holding edit, which does not answer; the step still waits', async () => {
  gatedRun('r-roles-edit');
  const res = await post('/api/namespaces/default/runs/r-roles-edit/steps/plan/approve', { message: 'Go.' }, EDITOR);
  assert.deepEqual(await refusalOf(res), [403, 'Ungranted']);
  assert.equal(askText(root, 'r-roles-edit', approvalAsk('plan', 1)) !== undefined, false, 'no approval was written: the step still waits');
});

test('a token holding admin answers the same approval, and it is written', async () => {
  gatedRun('r-roles-admin');
  const res = await post('/api/namespaces/default/runs/r-roles-admin/steps/plan/approve', { message: 'Go.' }, ADMIN);
  assert.equal(res.status, 202);
  assert.equal(askText(root, 'r-roles-admin', approvalAsk('plan', 1)) !== undefined, true);
});

test('REFUSED 403 ungranted: a command out of an agent’s reach (a token’s mint) is held, and no role grants it', async () => {
  const res = await post('/api/tokens', { name: 'minted-by-an-agent', user: 'operator' }, EDITOR);
  assert.deepEqual(await refusalOf(res), [403, 'Ungranted']);
});

test('the roles read a dry run: an upgrade or an adopt with ?dryRun=All is not held by a session, and without it the person keeps it', async () => {
  const session = sessionToken('t-roles-dry');
  for (const verb of ['upgrade', 'adopt']) {
    const url = `/api/factories/a/${verb}`;
    assert.deepEqual(await refusalOf(await post(url, {}, session)), [403, 'Ungranted'], verb);
    assert.notEqual((await post(`${url}?dryRun=All`, {}, session)).status, 403, `${verb} as a dry run`);
  }
});

test('the roles read a dry run of apply: a session is held on a write of a hire, and not on its ?dryRun=All', async () => {
  const session = sessionToken('t-roles-apply-dry');
  const url = '/api/namespaces/default/hires/step';
  assert.deepEqual(await refusalOf(await put(url, { agent: 'x' }, session)), [403, 'Ungranted']);
  const dry = await put(`${url}?dryRun=All`, { agent: 'x' }, session);
  assert.notEqual(dry.status, 403, JSON.stringify(await dry.json()));
});

test('a token holding edit is granted an upgrade by its roles, held or not: only a role it lacks refuses it', async () => {
  assert.notEqual((await post('/api/factories/a/upgrade', {}, EDITOR)).status, 403);
  assert.deepEqual(await refusalOf(await post('/api/factories/a/upgrade', {}, VIEWER)), [403, 'Ungranted']);
});

test('a read is answered to an agent’s token', async () => {
  const res = await app.request('/api/runs', { headers: { authorization: `Bearer ${EDITOR}` } });
  assert.equal(res.status, 200);
});

test('REFUSED 403 ungranted on the MCP port: a tool call reaches its endpoint through the app, so a token holding view alone is refused the same way', async () => {
  const client = new Client({ name: 'roles-test', version: '0.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch: async (url: string | URL, init?: RequestInit) => app.request(url, init),
      requestInit: { headers: { authorization: `Bearer ${VIEWER}` } },
    }),
  );
  const result = await client.callTool({ name: 'hold', arguments: { namespace: 'default', name: 'r-roles-port', why: 'by the port' } });
  assert.equal(result.isError, true);
  assert.equal(causeOf(result.structuredContent)?.reason, 'Ungranted');
  assert.equal(markerText(root, 'r-roles-port', 'hold') !== undefined, false, 'nothing is held');
  await client.close();
});

describe('a session is judged by its roles as every caller is', () => {
  test('a held call (a run deleted) is refused 403 ungranted without a role, and a binding to edit lets it through the roles', async () => {
    gatedRun('r-roles-held');
    const session = sessionToken('t-roles-held');
    const url = '/api/namespaces/default/runs/r-roles-held';
    const asked = () => app.request(url, { method: 'DELETE', headers: headersOf(session) });
    assert.deepEqual(await refusalOf(await asked()), [403, 'Ungranted']);
    assert.equal(runText(root, 'r-roles-held') !== undefined, true, 'the run is still there');
    bindImplementerToEdit();
    assert.notDeepEqual(await refusalOf(await asked()), [403, 'Ungranted']);
  });
});
