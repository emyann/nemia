/**
 * A subscription to the feed on the api, as `nemia apply -f subscription.yaml` and `nemia delete subscriptions/<name>` put and
 * take it, through their
 * entries of the package's command table: `PUT /api/subscriptions/:name` gives a long-lived task one, 201, with the agent whose
 * bindings its runs' factories must carry (`agent`) where one is asked for; a task never filed is the package's 404, one not long-lived,
 * minutes not
 * above zero and an agent that is no agent's name its 422, a name taken its 409; a body that is not one, and a name that names no file,
 * 400,
 * before anything is written; `DELETE /api/subscriptions/:name` takes it away, and a second is its 404; and a page on another site is
 * refused by the guard.
 *
 * At shipped defaults, over the harness's scratch store (`root`), and an engine of the test's whose `view` answers its tasks.
 */
import { causeOf, root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { DEFAULT_SELECTORS, engine } from 'agent-orchestrator';
import { rowDoc } from 'agent-orchestrator/testing';
import { appOf, liveOf } from '../src/app.ts';
import { Engine } from '../src/store.ts';

const BOARD = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };

/** The tasks the engine has filed, each by its state as the runtime folds it; a task never filed has no `filedAt`. */
const TASKS: Record<string, object> = {
  nemia: { filedAt: '2026-10-05T10:00:00.000Z', restartPolicy: 'Always', settled: null },
  job: { filedAt: '2026-10-05T10:00:00.000Z', settled: null },
};

const app = appOf(
  Layer.merge(
    liveOf(),
    Layer.succeed(Engine)({
      ...engine(process.env),
      view: (id: string) => Effect.succeed({ id, phase: 'pending', state: { settled: null, ...TASKS[id] } }),
    } as never),
  ),
).app;

/** The api's answer to `method` on the subscription `name` with `body`, as the board sends it unless `headers` say otherwise. */
async function asked(method: string, name: string, body?: unknown, headers: Record<string, string> = BOARD) {
  const res = await app.request(`/api/subscriptions/${name}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** The subscription `name`'s record as the store holds it, but when it was made; undefined where none is. */
const held = (name: string) => {
  const text = rowDoc(root, 'subscriptions', name);
  if (text === undefined) return undefined;
  const { createdAt: _made, ...rest } = JSON.parse(text) as Record<string, unknown>;
  return rest;
};

describe('A person subscribes a long-lived task: given by its words or the defaults, an empty selectors list as the default, each refusal writing nothing, and a scope stored with the agent it names', () => {
  const s = story(test);
  s.test(
    'a long-lived task is given a subscription, 200, by its words or the defaults; a name taken is a 409; it is taken away, then a 404',
    async () => {
      const put = await asked('PUT', 'watch', { task: 'nemia' });
      assert.equal(put.status, 200);
      const subscription = { task: 'nemia', selectors: [...DEFAULT_SELECTORS], digestEvery: 60, from: 'f0' };
      assert.deepEqual(put.body, { name: 'watch', subscription });
      assert.deepEqual(held('watch'), subscription, "the store's record holds it");
      const own = await asked('PUT', 'own', { task: 'nemia', selectors: ['reason=CheckPassed', 'agent=ada'], digestEvery: 15 });
      assert.equal(own.status, 200);
      assert.deepEqual(own.body.subscription, {
        task: 'nemia',
        selectors: ['reason=CheckPassed', 'agent=ada'],
        digestEvery: 15,
        from: 'f0',
      });
      const taken = await asked('PUT', 'watch', { task: 'nemia' });
      assert.equal(taken.status, 409);
      assert.equal(taken.body.reason, 'AlreadyExists');
      assert.deepEqual(taken.body.details, { kind: 'Subscription', name: 'watch' });
      assert.deepEqual(await asked('DELETE', 'watch'), { status: 200, body: { name: 'watch' } });
      assert.equal(held('watch') !== undefined, false, 'the record removed');
      const again = await asked('DELETE', 'watch');
      assert.equal(again.status, 404);
      assert.equal(again.body.reason, 'NotFound');
      assert.deepEqual(again.body.details, { kind: 'Subscription', name: 'watch' });
      assert.deepEqual((await asked('DELETE', 'own')).status, 200);
    },
  );
  s.test('?dryRun=All answers what the put would and writes nothing; a name taken is 409 and a bad body 422, as written', async () => {
    const dry = await app.request('/api/subscriptions/dry?dryRun=All', {
      method: 'PUT',
      headers: BOARD,
      body: JSON.stringify({ task: 'nemia' }),
    });
    assert.equal(dry.status, 200);
    assert.deepEqual(await dry.json(), {
      name: 'dry',
      subscription: { task: 'nemia', selectors: [...DEFAULT_SELECTORS], digestEvery: 60, from: 'f0' },
    });
    assert.equal(held('dry'), undefined, 'nothing written');
    await asked('PUT', 'dry-taken', { task: 'nemia' });
    const taken = await app.request('/api/subscriptions/dry-taken?dryRun=All', {
      method: 'PUT',
      headers: BOARD,
      body: JSON.stringify({ task: 'nemia' }),
    });
    assert.equal(taken.status, 409);
    const zero = await app.request('/api/subscriptions/dry?dryRun=All', {
      method: 'PUT',
      headers: BOARD,
      body: JSON.stringify({ task: 'nemia', digestEvery: 0 }),
    });
    assert.equal(zero.status, 422);
    assert.equal(held('dry'), undefined, 'nothing written');
    await asked('DELETE', 'dry-taken');
  });

  s.test('a selectors list sent empty comes to the default: nothing is stored with a filter that takes every line', async () => {
    const blank = await asked('PUT', 'blank', { task: 'nemia', selectors: [] });
    assert.equal(blank.status, 200);
    assert.deepEqual((blank.body.subscription as { selectors: string[] }).selectors, [...DEFAULT_SELECTORS]);
    assert.deepEqual(held('blank')?.selectors, [...DEFAULT_SELECTORS], "the store's record holds it");
    assert.equal((await asked('DELETE', 'blank')).status, 200);
  });
  s.test(
    'REFUSED: a task never filed is a 404, one not long-lived, a selector refused and minutes not above zero a 422, each before anything is written',
    async () => {
      const nowhere = await asked('PUT', 'a', { task: 'nowhere' });
      assert.equal(nowhere.status, 404);
      assert.equal(nowhere.body.reason, 'NotFound');
      assert.deepEqual(causeOf(nowhere.body), { reason: 'FieldValueNotFound', field: 'payload.task' });
      const job = await asked('PUT', 'a', { task: 'job' });
      assert.equal(job.status, 422);
      assert.deepEqual(causeOf(job.body), { reason: 'FieldValueInvalid', field: 'payload.task' });
      const zero = await asked('PUT', 'a', { task: 'nemia', digestEvery: 0 });
      assert.equal(zero.status, 422);
      assert.deepEqual(causeOf(zero.body), { reason: 'FieldValueInvalid', field: 'payload.digestEvery' });
      const nokey = await asked('PUT', 'a', { task: 'nemia', selectors: ['message=boom'] });
      assert.equal(nokey.status, 422);
      assert.deepEqual(causeOf(nokey.body), { reason: 'FieldValueInvalid', field: 'payload.selectors' });
      assert.equal(held('a') !== undefined, false, 'nothing written');
    },
  );
  s.test('REFUSED: a body that is not a subscription, and a name that names no file, 400 before anything is written', async () => {
    const refusedAt = async (body: unknown, field: string) => {
      const answer = await asked('PUT', 'b', body);
      assert.equal(answer.status, 400);
      assert.equal(causeOf(answer.body)?.field, field, 'the key it refused');
      assert.match(String(answer.body.message), /GET \/openapi\/v3\/nemia\/v1/, 'and where the shape is said');
    };
    await refusedAt('not json', 'payload');
    await refusedAt({}, 'payload.task');
    await refusedAt({ task: 'nemia', selectors: 'waits=person' }, 'payload.selectors');
    await refusedAt({ task: 'nemia', digestEvery: 'soon' }, 'payload.digestEvery');
    const dotted = await asked('PUT', '..up', { task: 'nemia' });
    assert.equal(dotted.status, 400);
    assert.match(String(dotted.body.message), /is no subscription's name/);
    assert.equal((await asked('DELETE', '..up')).status, 400);
    assert.equal(held('b') !== undefined, false, 'nothing written');
  });
  s.test("a subscription is stored with the agent its runs' factories must bind, as its scope", async () => {
    const put = await asked('PUT', 'floored', { task: 'nemia', agent: 'nemia' });
    assert.equal(put.status, 200);
    assert.deepEqual(
      (put.body.subscription as { scope?: unknown }).scope,
      { agent: 'nemia' },
      "the body carries the agent as the subscription's scope",
    );
    assert.deepEqual((held('floored') as { scope?: unknown }).scope, { agent: 'nemia' }, "the store's file holds it too");
    assert.equal((await asked('DELETE', 'floored')).status, 200);

    const none = await asked('PUT', 'open', { task: 'nemia' });
    assert.equal(none.status, 200);
    assert.equal(
      (none.body.subscription as { scope?: unknown }).scope,
      undefined,
      'a subscription asked for with no agent carries none, and every line is in its scope',
    );
    assert.equal((await asked('DELETE', 'open')).status, 200);
  });
  s.test(
    "REFUSED: an agent that is no agent's name is a 422 in the package's words; one of the wrong type a 400 naming the key",
    async () => {
      const nonsense = await asked('PUT', 'd', { task: 'nemia', agent: 'not/a-name' });
      assert.equal(nonsense.status, 422);
      assert.deepEqual(causeOf(nonsense.body), { reason: 'FieldValueInvalid', field: 'payload.agent' });
      const numbered = await asked('PUT', 'd', { task: 'nemia', agent: 7 });
      assert.equal(numbered.status, 400);
      assert.equal(causeOf(numbered.body)?.field, 'payload.agent');
      assert.equal(held('d') !== undefined, false, 'nothing written');
    },
  );
});
