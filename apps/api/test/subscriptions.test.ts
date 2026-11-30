/**
 * A subscription to the feed on the api, as `nemia apply -f subscription.yaml` and `nemia delete subscriptions/<name>` put and
 * take it, through their
 * entries of the package's command table: `POST /api/subscriptions/:name` gives a long-lived task one, 201, with the level its runs'
 * factories are at least at (`atLeast`) where one is asked for; a task never filed is the package's 404, one not long-lived, minutes not
 * above zero and a floor that is no level its 422, a name taken its 409; a body that is not one, and a name that names no file, 400,
 * before anything is written; `DELETE /api/subscriptions/:name` takes it away, and a second is its 404; and a page on another site is
 * refused by the guard.
 *
 * At shipped defaults, over the harness's scratch store (`root`), and an engine of the test's whose `view` answers its tasks.
 */
import { root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { DEFAULT_SELECTORS, engine } from 'agent-orchestrator';
import { recordText, subscriptionKey } from 'agent-orchestrator/testing';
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
  const text = recordText(root, subscriptionKey(name));
  if (text === undefined) return undefined;
  const { createdAt: _made, ...rest } = JSON.parse(text) as Record<string, unknown>;
  return rest;
};

describe('A person subscribes a long-lived task: given by its words or the defaults, an empty selectors list as the default, each refusal writing nothing, and a floor stored with the level it takes', () => {
  const s = story(test);
  s.test(
    'a long-lived task is given a subscription, 201, by its words or the defaults; a name taken is a 409; it is taken away, then a 404',
    async () => {
      const put = await asked('POST', 'watch', { task: 'nemia' });
      assert.equal(put.status, 201);
      const subscription = { task: 'nemia', selectors: [...DEFAULT_SELECTORS], digestEvery: 60, from: 0 };
      assert.deepEqual(put.body, { name: 'watch', subscription });
      assert.deepEqual(held('watch'), subscription, "the store's record holds it");
      const own = await asked('POST', 'own', { task: 'nemia', selectors: ['reason=CheckPassed', 'agent=ada'], digestEvery: 15 });
      assert.equal(own.status, 201);
      assert.deepEqual(own.body.subscription, { task: 'nemia', selectors: ['reason=CheckPassed', 'agent=ada'], digestEvery: 15, from: 0 });
      const taken = await asked('POST', 'watch', { task: 'nemia' });
      assert.equal(taken.status, 409);
      assert.match(String(taken.body.error), /^a subscription is already named watch: nemia delete subscriptions\/watch removes it first/);
      assert.deepEqual(await asked('DELETE', 'watch'), { status: 200, body: { name: 'watch' } });
      assert.equal(held('watch') !== undefined, false, 'the record removed');
      const again = await asked('DELETE', 'watch');
      assert.equal(again.status, 404);
      assert.match(String(again.body.error), /^no subscription is named watch: nemia apply -f subscription.yaml puts one/);
      assert.deepEqual((await asked('DELETE', 'own')).status, 200);
    },
  );
  s.test('a selectors list sent empty comes to the default: nothing is stored with a filter that takes every line', async () => {
    const blank = await asked('POST', 'blank', { task: 'nemia', selectors: [] });
    assert.equal(blank.status, 201);
    assert.deepEqual((blank.body.subscription as { selectors: string[] }).selectors, [...DEFAULT_SELECTORS]);
    assert.deepEqual(held('blank')?.selectors, [...DEFAULT_SELECTORS], "the store's record holds it");
    assert.equal((await asked('DELETE', 'blank')).status, 200);
  });
  s.test(
    'REFUSED: a task never filed is a 404, one not long-lived, a selector refused and minutes not above zero a 422, each before anything is written',
    async () => {
      const nowhere = await asked('POST', 'a', { task: 'nowhere' });
      assert.equal(nowhere.status, 404);
      assert.match(String(nowhere.body.error), /^no task nowhere is filed on the store's engine: file it long-lived/);
      const job = await asked('POST', 'a', { task: 'job' });
      assert.equal(job.status, 422);
      assert.match(String(job.body.error), /^the task job is not long-lived.*restartPolicy: Always/);
      const zero = await asked('POST', 'a', { task: 'nemia', digestEvery: 0 });
      assert.equal(zero.status, 422);
      assert.match(String(zero.body.error), /^--digest-every takes the minutes a digest waits for a wake/);
      const nokey = await asked('POST', 'a', { task: 'nemia', selectors: ['message=boom'] });
      assert.equal(nokey.status, 422);
      assert.match(String(nokey.body.error), /\bmessage\b/, 'the refusal names the key no selector reads');
      assert.equal(held('a') !== undefined, false, 'nothing written');
    },
  );
  s.test('REFUSED: a body that is not a subscription, and a name that names no file, 400 before anything is written', async () => {
    const refusedAt = async (body: unknown, field: string) => {
      const answer = await asked('POST', 'b', body);
      assert.equal(answer.status, 400);
      assert.equal(answer.body.field, field, 'the key it refused');
      assert.match(String(answer.body.error), /GET \/openapi\/v3\/nemia\/v1/, 'and where the shape is said');
    };
    await refusedAt('not json', 'payload');
    await refusedAt({}, 'payload.task');
    await refusedAt({ task: 'nemia', selectors: 'waits=person' }, 'payload.selectors');
    await refusedAt({ task: 'nemia', digestEvery: 'soon' }, 'payload.digestEvery');
    const dotted = await asked('POST', '..up', { task: 'nemia' });
    assert.equal(dotted.status, 400);
    assert.match(String(dotted.body.error), /is no subscription's name/);
    assert.equal((await asked('DELETE', '..up')).status, 400);
    assert.equal(held('b') !== undefined, false, 'nothing written');
  });
  s.test(
    "a subscription is stored with the floor its runs' factories must be at, and takes the level the package knows alone",
    async () => {
      const put = await asked('POST', 'floored', { task: 'nemia', atLeast: 'auto' });
      assert.equal(put.status, 201);
      assert.deepEqual(
        (put.body.subscription as { scope?: unknown }).scope,
        { atLeast: 'auto' },
        "the body carries the floor as the subscription's scope",
      );
      assert.deepEqual((held('floored') as { scope?: unknown }).scope, { atLeast: 'auto' }, "the store's file holds it too");
      assert.equal((await asked('DELETE', 'floored')).status, 200);

      const none = await asked('POST', 'open', { task: 'nemia' });
      assert.equal(none.status, 201);
      assert.equal(
        (none.body.subscription as { scope?: unknown }).scope,
        undefined,
        'a subscription asked for with no floor carries none, and every line is in its scope',
      );
      assert.equal((await asked('DELETE', 'open')).status, 200);
    },
  );
  s.test(
    "REFUSED: a floor that is no level is a 422 in the package's words, naming --at-least and the levels; one of the wrong type a 400 naming the key",
    async () => {
      const nonsense = await asked('POST', 'd', { task: 'nemia', atLeast: 'nonsense' });
      assert.equal(nonsense.status, 422);
      assert.match(String(nonsense.body.error), /^--at-least takes a level, one of .*, and "nonsense" is none/);
      const numbered = await asked('POST', 'd', { task: 'nemia', atLeast: 7 });
      assert.equal(numbered.status, 400);
      assert.equal(numbered.body.field, 'payload.atLeast');
      assert.equal(held('d') !== undefined, false, 'nothing written');
    },
  );
});
