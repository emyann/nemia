/**
 * Calls no role grants, judged where every endpoint passes (`readsBounded`): a live session's call that no role grants is answered
 * exactly as a person's would be and recorded once; a repeat records nothing; a call a bound role grants and a person's call record
 * nothing; a call no role grants is recorded. A POST’s answer names who said it, so it
 * is checked by its status; a GET’s, by its bytes.
 *
 * On the stand-ins: the runtime's test engine, its task `t-implement` at work so the session's token is live, and the test place, under
 * the run record this file seeds.
 */
import { root, userToken } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantAccess, plantRun, runText, testPlace, ungrantedCount } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import type { UngrantedCallList } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'r-ungranted';
beforeEachTest(() => {
  Effect.runSync(engineFor(standIn()).file({ id: 't-implement', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle('t-implement', 'working');
});
plantRun(
  root,
  R,
  JSON.stringify({
    id: R,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Be judged',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-09-14T06:00:00.000Z',
    stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'implement it.' }]),
    steps: { implement: { taskId: 't-implement' } },
  }),
);

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

const session = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).tokens.mint({
      agent: 'implementer',
      holds: 'agent',
      factory: 'default',
      run: R,
      workflow: 'build',
      step: 'implement',
      attempt: 1,
      task: 't-implement',
    });
  }).pipe(Effect.provide(tokenDoorAt(root))),
);
const AS_SESSION = { ...BOARD, authorization: `Bearer ${session}` };

const request = (url: string, headers: Record<string, string>, init: RequestInit = {}) => app().request(url, { headers, ...init });
const recorded = () => ungrantedCount(root);

/** The status and body of an answer, whole, but for the revision the list was read at: the store moves between two calls. */
const whole = async (res: Response) => ({
  status: res.status,
  body: (await res.text()).replace(/("remainingItemCount":\d+,"resourceVersion":")\d+/, '$1_'),
});

describe('a session’s call that no role grants is answered as today and recorded once; a granted call, a person’s and a refused one leave none', () => {
  const s = story(test);
  s.test('an ungranted GET is answered exactly as the person’s is, and recorded once; a repeat records nothing', async () => {
    await request('/api/runs', BOARD);
    const asPerson = await whole(await request('/api/runs', BOARD));
    const asSession = await whole(await request('/api/runs', AS_SESSION));
    assert.deepEqual(asSession, asPerson);
    assert.equal(recorded(), 1);
    await request('/api/runs', AS_SESSION);
    assert.equal(recorded(), 1);
  });
  s.test('an ungranted POST is answered and recorded', async () => {
    const res = await request(`/api/namespaces/default/runs/${R}/steps/implement/say`, AS_SESSION, {
      method: 'POST',
      body: JSON.stringify({ text: 'Start with the parser.' }),
    });
    assert.equal(res.status, 202, await res.clone().text());
    assert.equal(recorded(), 2);
  });
  s.test('the owner lists the calls no role granted, each counted once, store-wide and by the factory its request reached', async () => {
    const all = (await (await request('/api/ungrantedcalls', BOARD)).json()) as UngrantedCallList;
    const words = all.items.map(
      (item) =>
        `${item.status.request.verb} ${item.status.request.resource}${item.status.request.subresource === null ? '' : `/${item.status.request.subresource}`}`,
    );
    assert.deepEqual(words.sort(), ['create runs/say', 'list runs']);
    assert.ok(all.items.every((item) => item.status.count === 1 && item.status.subject.name === 'implementer'));
    const named = all.items.filter((item) => item.metadata.namespace === 'default');
    const inDefault = (await (await request('/api/namespaces/default/ungrantedcalls', BOARD)).json()) as UngrantedCallList;
    assert.deepEqual(inDefault.items.map((item) => item.metadata.name).sort(), named.map((item) => item.metadata.name).sort());
    assert.equal((await request('/api/namespaces/other/ungrantedcalls', BOARD)).status, 404);
    const first = all.items[0];
    assert.ok(first !== undefined);
    const one = await request(`/api/ungrantedcalls/${first.metadata.name}`, BOARD);
    assert.equal(one.status, 200);
    assert.equal(((await one.json()) as { metadata: { name: string } }).metadata.name, first.metadata.name);
    assert.equal((await request('/api/ungrantedcalls/none', BOARD)).status, 404);
    const table = await request('/api/ungrantedcalls', { ...BOARD, accept: 'application/json;as=Table;g=meta.k8s.io;v=v1' });
    assert.equal(((await table.json()) as { kind: string }).kind, 'Table');
  });
  s.test('a user bound to view is refused the list: the calls are read where the roles are', async () => {
    const viewer = userToken('ungranted-viewer', 'ungranted-viewer', 'view');
    const res = await request('/api/ungrantedcalls', { ...BOARD, authorization: `Bearer ${viewer}` });
    assert.equal(res.status, 403);
    assert.equal(
      ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.reason,
      'Ungranted',
    );
  });
  s.test('a person’s call records none', async () => {
    await request('/api/namespaces/default/runs', BOARD);
    assert.equal(recorded(), 2);
  });
  s.test('a standing token of another user, its own roles granting it, is answered 202 and nothing is recorded', async () => {
    const token = userToken('ungranted-ops', 'operator', 'edit');
    const res = await request(
      `/api/namespaces/default/runs/${R}/steps/implement/say`,
      { ...BOARD, authorization: `Bearer ${token}` },
      {
        method: 'POST',
        body: JSON.stringify({ text: 'Start with the parser.' }),
      },
    );
    assert.equal(res.status, 202, await res.clone().text());
    assert.equal(recorded(), 2);
  });
  s.test('once a role binds the agent to the call, a call it covers records none', async () => {
    Effect.runSync(
      Effect.gen(function* () {
        const door = yield* RoleDoor;
        yield* door.clusterBindings.write({
          namespace: null,
          name: 'implementers-read',
          since: '2026-12-03T00:00:00.000Z',
          spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Agent', name: 'implementer' }] },
        });
      }).pipe(Effect.provideService(StoreRoot, root)),
    );
    const res = await request('/api/namespaces/default/runs', AS_SESSION);
    assert.equal(res.status, 200);
    assert.equal(recorded(), 2);
  });
});

test('a held call is refused where the roles cannot be read, at record: the person keeps it, so nothing lets it through unjudged', async () => {
  plantAccess(root, 'cluster_role_bindings', '', 'unreadable', 'not a binding');
  const res = await request(`/api/namespaces/default/runs/${R}`, AS_SESSION, { method: 'DELETE' });
  assert.equal(res.status, 500, await res.clone().text());
  assert.equal(runText(root, R) !== undefined, true, 'the run is still there');
});
