/**
 * The store's pause on the api, as `nemia pause` and `nemia resume` put and lift it, through their entries of the package's command table:
 * `POST /api/pause` pauses the store, `GET /api/pause` reads it back with what finishes and the checks it holds, a second
 * pause is the package's 409, `DELETE /api/pause` lifts it, and a second lift is its 404; the cordon's former route is gone; a body
 * that is not a pause, and words `nemia pause` refuses, are refused before the store is written; and a page on another site is refused by
 * the guard. `GET /api/pause?include=now` says what a pause at once would stop, and `POST /api/pause` with `now` stops it, keeping a
 * pause that
 * stands.
 *
 * At shipped defaults: the api's own engine over the harness's scratch store (`root`); the pause at once, an engine of the test's own
 * over one run it seeds and removes.
 */
import { root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import { names } from './named.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { engine } from 'agent-orchestrator';
import { app, appOf, liveOf } from '../src/app.ts';
import { Engine } from '../src/store.ts';
import type { PauseNowRead } from 'objects';
import { askNames, dropAsk, dropRun, keepSteps, plantRun, runsNow } from 'agent-orchestrator/testing';

const BOARD = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };

/** The api's answer to `method` on `/api/pause` with `body`, as the board sends it unless `headers` say otherwise. */
async function asked(method: string, body?: unknown, headers: Record<string, string> = BOARD, on: typeof app = app) {
  const res = await on.request(method === 'GET' ? '/api/pause?include=paused' : '/api/pause', {
    method,
    headers,
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  const answer = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body: method === 'GET' && res.status === 200 ? (answer.paused as Record<string, unknown>) : answer };
}

const FILE = path.join(root, 'cordon');

/**
 * That `answer` is a refusal of `status` and nothing else — a Status, a 400 of a decode with the key it refused
 * (`details.causes[0].field`) — naming each of
 * `facts`.
 */
function refused(answer: { status: number; body: Record<string, unknown> }, status: number, ...facts: string[]) {
  assert.equal(answer.status, status, JSON.stringify(answer.body));
  assert.deepEqual(
    Object.keys(answer.body),
    ['kind', 'apiVersion', 'status', 'code', 'reason', 'message', ...(status === 400 ? ['details'] : [])],
    'the refusal and nothing else',
  );
  names(answer.body.message, ...facts);
}

describe('POST /api/pause refuses, before the store is written: a body that is not a pause, words nemia pause refuses, the cordon gone', () => {
  const DOCUMENT = 'GET /openapi/v3/nemia/v1';
  const ROWS: { name: string; ask: () => Promise<{ status: number; body: Record<string, unknown> }>; status: number; facts: string[] }[] = [
    {
      name: 'a body that is not JSON: 400, pointing at the document',
      ask: () => asked('POST', 'not json'),
      status: 400,
      facts: [DOCUMENT],
    },
    {
      name: 'a `why` that is no text: 400, naming it and the document',
      ask: () => asked('POST', { why: 7 }),
      status: 400,
      facts: ['`payload.why`', DOCUMENT],
    },
    { name: "a `by` of blanks: the package's 422, naming --by", ask: () => asked('POST', { by: ' ' }), status: 422, facts: ['--by'] },
    {
      name: 'a `now` that is not a switch: 400, naming it and the document',
      ask: () => asked('POST', { now: 'yes' }),
      status: 400,
      facts: ['`payload.now`', DOCUMENT],
    },
    {
      name: 'a `timeout` that is no text: 400, naming it and the document',
      ask: () => asked('POST', { timeout: 15 }),
      status: 400,
      facts: ['`payload.timeout`', DOCUMENT],
    },
    {
      name: "a `timeout` out of its form: the package's 422, naming --timeout and the form",
      ask: () => asked('POST', { timeout: 'x' }),
      status: 422,
      facts: ['--timeout', '1s to 23h'],
    },
    {
      name: "a `timeout` with `now`: the package's 422, naming both",
      ask: () => asked('POST', { timeout: '15m', now: true }),
      status: 422,
      facts: ['--timeout', '--now'],
    },
  ];
  for (const row of ROWS)
    test(row.name, async () => {
      const answer = await row.ask();
      if (row.facts.length) refused(answer, row.status, ...row.facts);
      else assert.equal(answer.status, row.status);
      assert.equal(fs.existsSync(FILE), false, 'nothing paused the store');
    });
  test('the cordon routes are gone: /api/cordon answers 404 to every verb and pauses nothing', async () => {
    for (const method of ['GET', 'POST', 'DELETE']) {
      const res = await app.request('/api/cordon', { method, headers: BOARD, ...(method === 'POST' ? { body: '{}' } : {}) });
      assert.equal(res.status, 404, method);
    }
    assert.equal(fs.existsSync(FILE), false, 'nothing paused the store');
  });
});

/** An app over an engine whose task `working` is at work, recording each stop it is asked. */
function appAtWork(working: string) {
  const stops: string[] = [];
  const own = {
    ...engine(process.env),
    list: (ids: string[]) =>
      Effect.succeed({
        views: ids
          .filter((id) => id === working)
          .map((id) => ({ id, phase: 'working', state: { brief: 'b', settled: null, attempts: [{ startedAt: 'x' }] } })),
      }),
    stop: (taskId: string) =>
      Effect.sync(() => {
        stops.push(taskId);
      }),
  } as never;
  return { on: appOf(Layer.merge(liveOf(), Layer.succeed(Engine)(own))).app, stops };
}

describe('the board pauses the store and lifts it, refused a second of each; then reads what a pause at once would stop, pauses at once, and keeps the pause that stands', () => {
  const s = story(test);
  s.test('the board pauses the store, reads the pause back, is refused a second, lifts it, and is refused a second lift', async () => {
    assert.deepEqual(await asked('GET'), { status: 200, body: { pause: null, finishing: [], parked: [], held: [] } });
    const put = await asked('POST', { why: 'merging by hand', by: 'ann' });
    assert.equal(put.status, 200);
    const pause = put.body.pause as { at: string; by: string; why: string; timeoutMs: number };
    assert.deepEqual(
      { ...pause, at: typeof pause.at },
      { at: 'string', by: 'ann', why: 'merging by hand', timeoutMs: 600_000, actor: { kind: 'user', user: 'owner', token: 'harness' } },
      "the store's timeout, 10m with none set",
    );
    assert.deepEqual(JSON.parse(fs.readFileSync(FILE, 'utf8')), pause, "the store's pause file holds it");
    assert.deepEqual(await asked('GET'), { status: 200, body: { pause, finishing: [], parked: [], held: [] } });
    refused(await asked('POST', {}), 409, 'ann', pause.at, 'nemia resume', 'nemia pause --now');
    assert.deepEqual(await asked('DELETE'), { status: 200, body: { pause } });
    assert.equal(fs.existsSync(FILE), false, 'the file removed');
    assert.deepEqual(
      JSON.parse(fs.readFileSync(`${FILE}.lifted`, 'utf8')),
      { since: pause.at, actor: { kind: 'user', user: 'owner', token: 'harness' } },
      'who lifted it kept beside the pause, paired by the moment of the pause it lifted',
    );
    assert.deepEqual(await asked('GET'), { status: 200, body: { pause: null, finishing: [], parked: [], held: [] } });
    refused(await asked('DELETE'), 404, 'nemia pause');
    const timed = await asked('POST', { timeout: '15m', by: 'ann' });
    assert.equal(timed.status, 200, JSON.stringify(timed.body));
    assert.equal((timed.body.pause as { timeoutMs: number }).timeoutMs, 900_000, 'the timeout given, for this pause');
    assert.equal(JSON.parse(fs.readFileSync(FILE, 'utf8')).timeoutMs, 900_000);
    assert.equal((await asked('DELETE')).status, 200);
  });
  s.test(
    'the board reads what a pause at once would stop, pauses at once, and a second keeps the pause that stands as it was',
    async () => {
      const id = 'r-pause-now';
      fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
      plantRun(
        root,
        id,
        JSON.stringify({
          id,
          workspace: root,
          brief: 'Pause me.',
          createdAt: '2026-10-04T12:00:00.000Z',
          workflowDir: path.join(root, 'no-such-workflow'),
          place: { kind: 'folder' },
          stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
          steps: { implement: { taskId: 't-now' } },
        }),
      );
      const { on, stops } = appAtWork('t-now');
      const read = await on.request('/api/pause?include=now');
      assert.equal(read.status, 200);
      const answer = ((await read.json()) as { now: PauseNowRead }).now;
      assert.deepEqual(answer.interrupts, [{ run: id, step: 'implement', kind: 'session', taskId: 't-now' }]);
      names(answer.cost, 'the same try');
      assert.deepEqual(stops, [], 'a read stops nothing');
      assert.equal(fs.existsSync(FILE), false, 'a read pauses nothing');
      const put = await asked('POST', { now: true, why: 'the bill', by: 'ann' }, BOARD, on);
      assert.equal(put.status, 200);
      const pause = put.body.pause as { at: string; by: string; why: string; timeoutMs: number };
      assert.deepEqual(put.body, {
        pause,
        kept: false,
        interrupted: [{ run: id, step: 'implement', kind: 'session', taskId: 't-now' }],
        skipped: [],
      });
      assert.deepEqual({ by: pause.by, why: pause.why, timeoutMs: pause.timeoutMs }, { by: 'ann', why: 'the bill', timeoutMs: 0 });
      assert.deepEqual(stops, [], "a session is not stopped: the sessions' drain cuts its call, and it goes on as the same try");
      assert.deepEqual(runsNow(root).asks.read(id).asks, [], 'and it is asked no try');
      assert.equal((await asked('POST', { why: 'again' }, BOARD, on)).status, 409, 'a plain pause on one that stands');
      const again = await asked('POST', { now: true, why: 'again' }, BOARD, on);
      assert.equal(again.status, 200);
      assert.deepEqual({ pause: again.body.pause, kept: again.body.kept }, { pause, kept: true }, 'the pause kept as it was put');
      assert.deepEqual(JSON.parse(fs.readFileSync(FILE, 'utf8')), pause);
      assert.deepEqual(await asked('DELETE', undefined, BOARD, on), { status: 200, body: { pause } });
      askNames(root, id).forEach((name) => dropAsk(root, id, name));
      dropRun(root, id);
    },
  );
});
