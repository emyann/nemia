/**
 * How a watch's stream says that it failed (`watchStreamed`): one ERROR, last, carrying the Status of what its work failed with — a
 * `WatchRefused`'s own, a refusal's by the api's one map, an InternalError for anything else — and none where the work ends well, its
 * reader is gone, or its fiber was interrupted with no abort, as an api that shuts down does. And the Status of a refused answer,
 * whatever its body.
 */
import '../../test/harness.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Schema } from 'effect';
import { Hono } from 'hono';
import { SSEStreamingApi } from 'hono/streaming';
import { API_VERSION, NotFound, Status, watchEventOf } from 'objects';
import { until } from '../../test/waits.ts';
import type { ApiEnv } from '../layer.ts';
import { statusOfRefused } from '../objects/refused.ts';
import { bookmarkOf } from './frames.ts';
import { exitTaken, statusAnswered, WatchRefused, watchStreamed } from './streamed.ts';

const decoded = Schema.decodeUnknownSync(Schema.fromJsonString(watchEventOf(Schema.Unknown)));

type Work = Parameters<typeof watchStreamed>[1];

const over = (work: Work) => new Hono<ApiEnv>().get('/watch', (c) => watchStreamed(c, work));

/** Every event the stream of `work` sent, read to its end. */
const eventsOf = async (work: Work) => {
  const text = await (await over(work).request('/watch')).text();
  return text
    .split('\n\n')
    .filter((frame) => frame !== '')
    .map((frame) => decoded(frame.replace(/^data: /, '')));
};

/** The one ERROR of `events`, which is their last. */
const errorOf = (events: Awaited<ReturnType<typeof eventsOf>>) => {
  const last = events.at(-1);
  assert.ok(last?.type === 'ERROR', `the last event is an ERROR: ${JSON.stringify(events)}`);
  assert.equal(events.filter((e) => e.type === 'ERROR').length, 1);
  return last.object;
};

const TOO_LONG = new Status({
  kind: 'Status',
  apiVersion: API_VERSION,
  status: 'Failure',
  code: 422,
  reason: 'Invalid',
  message: 'too long',
  details: { causes: [{ reason: 'AnswerTooLong' }] },
});

test('work that fails with a WatchRefused sends what it wrote, then one ERROR of its Status, and the stream ends', async () => {
  const events = await eventsOf(async (write) => {
    await write(bookmarkOf('Card', '7'));
    throw new WatchRefused({ status: TOO_LONG });
  });
  assert.deepEqual(
    events.map((e) => e.type),
    ['BOOKMARK', 'ERROR'],
  );
  assert.deepEqual(errorOf(events), TOO_LONG);
});

test('an effect that fails, or dies, fails the work with what it failed with', async () => {
  const failed = await eventsOf(async () => exitTaken(await Effect.runPromiseExit(Effect.fail(new WatchRefused({ status: TOO_LONG })))));
  assert.deepEqual(errorOf(failed), TOO_LONG);
  const died = await eventsOf(async () => exitTaken(await Effect.runPromiseExit(Effect.die(new Error('the disk is gone')))));
  assert.equal(errorOf(died).reason, 'InternalError');
});

test("work that throws an error of the api's is said by its reason, and any other Error as an InternalError in its words", async () => {
  const refused = errorOf(await eventsOf(() => Promise.reject(new NotFound({ message: 'no such card' }))));
  assert.deepEqual([refused.code, refused.reason], [404, 'NotFound']);
  const thrown = errorOf(await eventsOf(() => Promise.reject(new Error('the disk is gone'))));
  assert.deepEqual([thrown.code, thrown.reason, thrown.message], [500, 'InternalError', 'the disk is gone']);
});

test('work that ends well, and an effect interrupted with no abort, send no ERROR', async () => {
  assert.deepEqual(await eventsOf(() => Promise.resolve()), []);
  assert.deepEqual(await eventsOf(async () => exitTaken(await Effect.runPromiseExit(Effect.interrupt))), []);
});

test('work that fails once its reader is gone writes no ERROR', async (t) => {
  const written = vi.spyOn(SSEStreamingApi.prototype, 'writeSSE');
  const closed = vi.spyOn(SSEStreamingApi.prototype, 'close');
  t.onTestFinished(() => {
    written.mockRestore();
    closed.mockRestore();
  });
  const res = await over(async (write, gone) => {
    await write(bookmarkOf('Card', '7'));
    if (!gone.aborted) await new Promise<void>((resolve) => gone.addEventListener('abort', () => resolve(), { once: true }));
    throw new Error('read after its reader left');
  }).request('/watch');
  const reader = res.body?.getReader();
  await reader?.read();
  await reader?.cancel();
  await until(t, () => closed.mock.calls.length > 0, 'the stream closed', { everyMs: 20 });
  assert.equal(written.mock.calls.length, 1, 'the BOOKMARK alone');
});

test("a refused answer's Status is its body's, and an InternalError where the body is none", async () => {
  const said = statusOfRefused(new NotFound({ message: 'no such factory' }));
  assert.deepEqual(await statusAnswered(Response.json(said, { status: 404 })), said);
  for (const body of ['', 'oops', '{}']) assert.equal((await statusAnswered(new Response(body, { status: 500 }))).reason, 'InternalError');
});
