/**
 * A factory's Secrets at the api, on the stand-ins: a session is refused every write of one whatever its roles and whatever its factory's
 * access mode, and is told so where it asks; a program and a user go on to their roles; and a value is in no answer, no audit entry and
 * no line the daemon logs. Who is barred is proved (`agent-orchestrator/contracts/session-barred.contract.ts`), and which value is kept
 * (`secret-value.contract.ts`): here is that the judgement of a call asks them.
 */
import { causeOf, PERSON_TOKEN, root } from './harness.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import type { SelfSubjectAccessReview } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));
const TASKS = { session: 't-secret-step', program: 't-secret-program' };
const R = 'r-secrets';
beforeEachTest(() => {
  for (const id of Object.values(TASKS)) {
    Effect.runSync(engineFor(standIn()).file({ id, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
    standIn().settle(id, 'working');
  }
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
    brief: 'Be refused',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-09-14T06:00:00.000Z',
    stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'implement it.' }]),
    steps: { implement: { taskId: TASKS.session } },
  }),
);

const minted = (held: { holds: 'agent' | 'program'; agent: string; run: string | null; step: string | null; task: string }) =>
  Effect.runSync(
    Effect.flatMap(TokenDoor, (door) => door.tokens.mint({ ...held, factory: 'default', workflow: null, attempt: 1 })).pipe(
      Effect.provide(tokenDoorAt(root)),
    ),
  );
const SESSION = minted({ holds: 'agent', agent: 'keen', run: R, step: 'implement', task: TASKS.session });
const PROGRAM = minted({ holds: 'program', agent: 'rotate', run: null, step: null, task: TASKS.program });

const bound = (name: string, role: string, subject: { kind: 'Agent' | 'Program'; name: string }) =>
  Effect.runSync(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.bindings.write({
        namespace: 'default',
        name,
        since: '2026-12-31T00:00:00.000Z',
        spec: { roleRef: { kind: 'ClusterRole', name: role }, subjects: [subject] },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
bound('keen-admin', 'admin', { kind: 'Agent', name: 'keen' });
bound('rotate-edit', 'edit', { kind: 'Program', name: 'rotate' });

const SECRET = '/api/namespaces/default/secrets/github';
const KEY = `${SECRET}/keys/token`;
const send = (method: string, url: string, token: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      'sec-fetch-site': 'same-origin',
      origin: 'http://localhost:5173',
      host: '127.0.0.1:8787',
      authorization: `Bearer ${token}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const moded = async (mode: 'record' | 'refuse') => {
  assert.equal((await send('PUT', '/api/factories/default/access', PERSON_TOKEN, { mode })).status, 200);
};

test('REFUSED: an agent bound to admin sets, unsets and removes no Secret at any access mode, and is told so where it asks', async () => {
  for (const mode of ['record', 'refuse'] as const) {
    await moded(mode);
    for (const [method, url, body] of [
      ['PUT', KEY, { value: 'from-a-session' }],
      ['DELETE', KEY, undefined],
      ['DELETE', SECRET, undefined],
    ] as const) {
      const res = await send(method, url, SESSION, body);
      assert.equal(res.status, 403, `${mode}: ${method} ${url}`);
      assert.equal(causeOf(await res.json())?.reason, 'PersonOnly');
    }
    const asked = await send('POST', '/api/selfsubjectaccessreviews', SESSION, {
      spec: { resourceAttributes: [{ verb: 'update', resource: 'secrets', subresource: 'keys', name: 'github', namespace: 'default' }] },
    });
    const [decision] = ((await asked.json()) as SelfSubjectAccessReview).status.decisions;
    assert.deepEqual([decision?.allowed, decision?.reason], [false, 'SessionBarred']);
  }
  assert.equal((await send('GET', SECRET, PERSON_TOKEN)).status, 404, 'nothing was set');
});

test('a program bound to edit sets a key', async () => {
  await moded('refuse');
  const res = await send('PUT', KEY, PROGRAM, { value: 'from-a-program' });
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal((await send('DELETE', SECRET, PERSON_TOKEN)).status, 200);
});

test('a value is in no answer, no audit entry and no line logged, refused, tried dry, set, read or removed', async () => {
  const MARK = 'marker-7f3a9c';
  const logged = (['log', 'info', 'warn', 'error'] as const).map((level) => vi.spyOn(console, level));
  const written = [vi.spyOn(process.stdout, 'write'), vi.spyOn(process.stderr, 'write')];
  const answers: [number, string][] = [];
  for (const [method, url, body] of [
    ['PUT', KEY, { value: `${MARK}\${HOME}` }],
    ['PUT', KEY, { value: [MARK] }],
    ['PUT', `${KEY}?dryRun=All`, { value: MARK }],
    ['PUT', KEY, { value: MARK }],
    ['GET', SECRET, undefined],
    ['GET', '/api/namespaces/default/secrets', undefined],
    ['DELETE', SECRET, undefined],
    ['GET', '/api/auditevents', undefined],
  ] as const) {
    const res = await send(method, url, PERSON_TOKEN, body);
    answers.push([res.status, await res.text()]);
  }
  assert.deepEqual(
    answers.map(([status]) => status),
    [422, 400, 200, 200, 200, 200, 200, 200],
    JSON.stringify(answers),
  );
  assert.match(answers.at(-1)?.[1] ?? '', /secrets\/github\/keys\/token/, 'the audit names the key');
  const said = JSON.stringify([answers, [...logged, ...written].map((spy) => spy.mock.calls.map((call) => String(call[0])))]);
  assert.equal(said.includes(MARK), false);
});
