/**
 * A factory's access mode (`PUT /api/factories/:name/access`): at `record`, a session's call no role grants is answered as today; the
 * person's switch to `refuse` previews first (`?dryRun=All`) and lists what would be refused; at `refuse` the same call is answered 403
 * (`Forbidden`, reason `ungranted`) and still recorded, health and discovery are granted to every caller by the built-in binding, and a
 * role that covers the call lets it through; no session writes the mode. Each answer is checked by its status and reason, never its words.
 *
 * On the stand-ins: the runtime's test engine, its task `t-implement` at work so the session's token is live, and the test place, under
 * the run record this file seeds.
 */
import { root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantRecord, plantRun, testPlace, ungrantedCount } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'r-access';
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

const ACCESS = '/api/factories/default/access';
const put = (headers: Record<string, string>, mode: string, query = '') =>
  request(`${ACCESS}${query}`, headers, { method: 'PUT', body: JSON.stringify({ mode }) });
const reasonOf = async (res: Response) =>
  ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
    ?.causes?.[0]?.reason;

describe('a factory at refuse answers 403 to what no role grants', () => {
  const s = story(test);
  s.test('at record a session’s ungranted call is answered and recorded', async () => {
    const res = await request('/api/namespaces/default/runs', AS_SESSION);
    assert.equal(res.status, 200);
    assert.equal(recorded(), 1);
  });
  s.test('a session never writes the mode', async () => {
    const res = await put(AS_SESSION, 'refuse');
    assert.equal(res.status, 403);
    assert.equal(await reasonOf(res), 'Ungranted');
  });
  s.test('the person’s dry run lists what would be refused and writes nothing', async () => {
    const res = await put(BOARD, 'refuse', '?dryRun=All');
    assert.equal(res.status, 200, await res.clone().text());
    const answer = (await res.json()) as {
      dryRun: boolean;
      mode: string;
      refused: { subject: { name: string }; request: { verb: string; resource: string; subresource: string | null } }[];
    };
    assert.equal(answer.dryRun, true);
    assert.deepEqual(
      answer.refused.map((row) => [row.subject.name, row.request.verb, row.request.resource, row.request.subresource]),
      [
        ['implementer', 'list', 'runs', null],
        ['implementer', 'update', 'factories', 'access'],
      ],
    );
    const factory = (await (await request('/api/factories/default', BOARD)).json()) as { spec: { access?: string } };
    assert.equal(factory.spec.access, undefined);
  });
  s.test('the person’s switch to refuse is written and served on the factory', async () => {
    const res = await put(BOARD, 'refuse');
    assert.equal(res.status, 200, await res.clone().text());
    const factory = (await (await request('/api/factories/default', BOARD)).json()) as { spec: { access?: string } };
    assert.equal(factory.spec.access, 'refuse');
  });
  s.test('at refuse the session’s ungranted call is 403 ungranted and still recorded', async () => {
    const before = recorded();
    const res = await request('/api/namespaces/default/cards', AS_SESSION);
    assert.equal(res.status, 403);
    assert.equal(await reasonOf(res), 'Ungranted');
    assert.equal(recorded(), before + 1);
  });
  s.test('health and discovery are granted to every caller, and nothing is recorded', async () => {
    const before = recorded();
    assert.equal((await request('/api/health', AS_SESSION)).status, 200);
    assert.equal((await request('/api/', AS_SESSION)).status, 200);
    assert.equal(recorded(), before);
  });
  s.test('the person is never refused', async () => {
    assert.equal((await request('/api/namespaces/default/runs', BOARD)).status, 200);
  });
  s.test('once a role binds the agent to the call, it is let through', async () => {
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
    assert.equal((await request('/api/namespaces/default/runs', AS_SESSION)).status, 200);
  });
  s.test('back at record, an ungranted call is answered again', async () => {
    Effect.runSync(
      Effect.gen(function* () {
        yield* (yield* RoleDoor).clusterBindings.remove(null, 'implementers-read', 'user');
      }).pipe(Effect.provideService(StoreRoot, root)),
    );
    assert.equal((await put(BOARD, 'record')).status, 200);
    assert.equal((await request('/api/namespaces/default/runs', AS_SESSION)).status, 200);
  });
  s.test('a mode that does not read fails the call closed, and a call the roles grant never reads it', async () => {
    plantRecord(root, '/registry/access/default', 'not json');
    assert.equal((await request('/api/health', AS_SESSION)).status, 200);
    const before = recorded();
    const res = await request('/api/namespaces/default/cards', AS_SESSION);
    assert.equal(res.status, 500);
    assert.equal(recorded(), before);
    assert.equal((await put(BOARD, 'record')).status, 200);
  });
});
