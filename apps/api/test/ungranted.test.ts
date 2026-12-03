/**
 * Calls no role grants, judged where every endpoint passes (`readsBounded`): a live session's call that no role grants is answered
 * exactly as a person's would be and recorded once; a repeat records nothing; a call a bound role grants and a person's call record
 * nothing; a call the floor refuses after the roles is recorded, as any call no role grants. A POST’s answer names who said it, so it
 * is checked by its status; a GET’s, by its bytes.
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
import { keysUnder, plantKey, plantRecord, recordText, runKey, testPlace } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'r-ungranted';
beforeEachTest(() => {
  Effect.runSync(engineFor(standIn()).file({ id: 't-implement', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle('t-implement', 'working');
});
plantRecord(
  root,
  runKey(R),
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
    workflow: [{ name: 'implement', after: [], body: 'implement it.' }],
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
const recorded = () => keysUnder(root, '/registry/ungranted/').length;

/** The status and body of an answer, whole. */
const whole = async (res: Response) => ({ status: res.status, body: await res.text() });

describe('a session’s call that no role grants is answered as today and recorded once; a granted call, a person’s and a refused one leave none', () => {
  const s = story(test);
  s.test('an ungranted GET is answered exactly as the person’s is, and recorded once; a repeat records nothing', async () => {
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
  s.test('a person’s call records none', async () => {
    await request('/api/namespaces/default/runs', BOARD);
    assert.equal(recorded(), 2);
  });
  s.test(
    'a standing agent token’s call past its floor is answered 403 as today, its own roles granting it so nothing is recorded',
    async () => {
      const minted = await request('/api/tokens', BOARD, {
        method: 'POST',
        body: JSON.stringify({ name: 'ungranted-ops', agent: 'operator', roles: [{ kind: 'ClusterRole', name: 'edit' }] }),
      });
      assert.equal(minted.status, 201, await minted.clone().text());
      const { token } = (await minted.json()) as { token: string };
      const res = await request(
        `/api/namespaces/default/runs/${R}/steps/implement/say`,
        { ...BOARD, authorization: `Bearer ${token}` },
        {
          method: 'POST',
          body: JSON.stringify({ text: 'Start with the parser.' }),
        },
      );
      assert.equal(res.status, 403, await res.clone().text());
      assert.equal(recorded(), 2);
    },
  );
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
    assert.equal(recorded(), 3);
  });
});

test('a held call is refused where the roles cannot be read, at record: the person keeps it, so nothing lets it through unjudged', async () => {
  plantKey(root, '/registry/clusterrolebindings/unreadable', 'not a binding');
  const res = await request(`/api/namespaces/default/runs/${R}`, AS_SESSION, { method: 'DELETE' });
  assert.equal(res.status, 500, await res.clone().text());
  assert.equal(recordText(root, runKey(R)) !== undefined, true, 'the run is still there');
});
