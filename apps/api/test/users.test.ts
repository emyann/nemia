/**
 * A user is a name a token proves, and the owner is one: a token of `operator`, bound only to `view`, reads and is refused 403
 * (`ungranted`) a write its binding does not grant, and who-am-I (`GET /api/selfsubjectreview`, a read no floor judges) answers its name;
 * the owner's token is granted by the built-in binding `system:owner`, which cannot be written nor removed; and another user mints no
 * token, which is the owner's alone (`person-only`). Statuses and refusal words are asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine and the test place.
 */
import { PERSON_TOKEN, userToken } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import type { SelfSubjectReview } from 'objects';
import { appOver, eachTest } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

/** A token of the user `operator`, bound to the built-in `view` and nothing else. */
const OPERATOR = userToken('users-operator', 'operator', 'view');

/** A request as a client sends one, presenting `bearer`. */
const send = (method: string, url: string, bearer: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: { ...BOARD, authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const reasonOf = async (res: Response) => ((await res.json()) as { reason?: string }).reason;

test('who-am-I answers the user the token signs in, in the group of every caller', async () => {
  for (const [bearer, username] of [
    [OPERATOR, 'operator'],
    [PERSON_TOKEN, 'owner'],
  ] as const) {
    const res = await send('GET', '/api/selfsubjectreview', bearer);
    assert.equal(res.status, 200, username);
    const review = (await res.json()) as SelfSubjectReview;
    assert.equal(review.status.userInfo.username, username);
    assert.deepEqual(review.status.userInfo.groups, ['system:authenticated']);
  }
});

test('a token of operator, bound to view, reads and is refused a write its binding does not grant', async () => {
  assert.equal((await send('GET', '/api/runs', OPERATOR)).status, 200);
  const write = await send('POST', '/api/namespaces/default/cards', OPERATOR, { body: 'a note on tides' });
  assert.equal(write.status, 403);
  assert.equal(await reasonOf(write), 'ungranted');
});

test('REFUSED 403 person-only: another user mints no token and lists none, whatever its binding', async () => {
  const mint = await send('POST', '/api/tokens', OPERATOR, { name: 'users-by-operator', user: 'operator' });
  assert.equal(mint.status, 403);
  const list = await send('GET', '/api/tokens', OPERATOR);
  assert.equal(list.status, 403);
});

test('REFUSED: the built-in binding system:owner is written by no one and removed by no one', async () => {
  const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'operator' }] };
  assert.equal((await send('PUT', '/api/clusterrolebindings/system:owner', PERSON_TOKEN, spec)).status, 422);
  assert.equal((await send('DELETE', '/api/clusterrolebindings/system:owner', PERSON_TOKEN, {})).status, 422);
});

test('the built-in binding system:owner is listed, binding admin to the user owner', async () => {
  const res = await send('GET', '/api/clusterrolebindings/system:owner', PERSON_TOKEN);
  assert.equal(res.status, 200);
  const binding = (await res.json()) as { spec: { roleRef: { name: string }; subjects: Array<{ kind: string; name: string }> } };
  assert.equal(binding.spec.roleRef.name, 'admin');
  assert.deepEqual(binding.spec.subjects, [{ kind: 'User', name: 'owner' }]);
});
