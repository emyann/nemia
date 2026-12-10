/**
 * A runs watch narrowed to the runs not finished (`?watch=true&fieldSelector=status.state!%3Dfinished`), the read sdlc's programs follow
 * the factory by, on a store whose full list is past the app's answer bound (`AnswerBound`): the full list and the unnarrowed watch are
 * refused 422, the narrowed watch answers the runs not finished then a BOOKMARK, and a run that finishes arrives DELETED. The bound is
 * measured from the store's own answers, halfway between the narrowed list and the full one.
 */
import { root } from '../../test/harness.ts';
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { plantRecord, runKey, testPlace, keepSteps } from 'agent-orchestrator/testing';
import { WatchedObject, watchEventOf } from 'objects';
import { AnswerBound, Beats } from '../layer.ts';
import { appOver, beforeEachTest, eachTest, engineFor } from '../../test/placed.ts';
import { until, type Waiter } from '../../test/waits.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const WatchEvent = watchEventOf(WatchedObject);
type WatchEvent = typeof WatchEvent.Type;

/** An instant `m` minutes into the fixtures' hour. */
const at = (m: number) => new Date(Date.UTC(2026, 9, 4, 10, m)).toISOString();

const DONE = { outcome: 'done', summary: 'Wrote it.', needs: null, artifacts: [] };
const BLOCKED = { outcome: 'blocked', summary: 'Could not.', needs: 'a key', artifacts: [] };

/** A task on the engine, at work from `from`, and signed `closeout` at `to` where one is given. */
function journalled(taskId: string, from: string, end?: { to: string; closeout: typeof DONE | typeof BLOCKED }) {
  Effect.runSync(engine().file({ id: taskId, brief: 'Write it.', cwd: root, harness: 'codex' }));
  const begun = { startedAt: from, spawnedAt: from };
  if (!end) standIn().settle(taskId, 'working', begun);
  else
    standIn().settle(taskId, end.closeout.outcome === 'done' ? 'succeeded' : 'failed', {
      ...begun,
      endedAt: end.to,
      exitCode: 0,
      closeout: end.closeout,
    });
}

/** A folder run of one step, created at `created`. */
function aRun(id: string, created: string) {
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  plantRecord(
    root,
    runKey(id),
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', id, 'work'),
      brief: `List ${id}.`,
      createdAt: created,
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
      steps: { write: { taskId: `${id}-write` } },
    }),
  );
}

beforeEachTest(() => {
  for (const [i, id] of ['b-first', 'b-second', 'b-third', 'b-fourth', 'b-fifth'].entries()) {
    journalled(`${id}-write`, at(i), { to: at(20 + i), closeout: DONE });
    aRun(id, at(i));
  }
  journalled('b-asks-write', at(20), { to: at(25), closeout: BLOCKED });
  aRun('b-asks', at(20));
  journalled('b-moves-write', at(30));
  aRun('b-moves', at(30));
});

const NARROW = 'fieldSelector=status.state!%3Dfinished';

/** The length of the JSON of the answer to `address` on `app`. */
const measured = async (app: ReturnType<typeof appOver>, address: string) => {
  const res = await app.request(address);
  assert.equal(res.status, 200, address);
  return (await res.text()).length;
};

/** A watch opened on `url`: each event as it arrives, and the abort that ends it. */
async function watch(t: Waiter, app: ReturnType<typeof appOver>, url: string) {
  const gone = new AbortController();
  const res = await app.request(url, { signal: gone.signal });
  assert.equal(res.status, 200, url);
  const events: WatchEvent[] = [];
  const reader = res.body?.getReader();
  assert.ok(reader, 'the stream has a body');
  const decoder = new TextDecoder();
  let held = '';
  const read = (async () => {
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done) return;
      held += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = held.indexOf('\n\n')) !== -1) {
        const frame = held.slice(0, end);
        held = held.slice(end + 2);
        const data = frame
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trimStart())
          .join('\n');
        if (data !== '') events.push(Schema.decodeUnknownSync(WatchEvent)(JSON.parse(data)));
      }
    }
  })();
  const stop = async () => {
    gone.abort();
    await reader.cancel().catch(() => undefined);
    await read;
  };
  return { events, stop, wait: (ok: () => boolean, what: string) => until(t, ok, what, { everyMs: 20 }) };
}

test('a watch of the runs not finished answers on a store whose full list is past the bound, then sends a run that finishes DELETED', async (t: TestContext &
  Waiter) => {
  const open = appOver(standIn(), stand());
  const full = await measured(open, '/api/runs?limit=500');
  const narrow = await measured(open, `/api/runs?${NARROW}&limit=500`);
  assert.ok(full > narrow, 'the full list is longer than the narrowed one');
  const bound = Math.floor((full + narrow) / 2);
  const app = appOver(
    standIn(),
    stand(),
    Layer.succeed(AnswerBound)(bound),
    Layer.succeed(Beats)({ ...Beats.defaultValue(), feed: '50 millis', watch: '50 millis' }),
  );
  assert.equal((await app.request('/api/runs?limit=500')).status, 422, 'the full list is past the bound');
  assert.equal((await app.request('/api/runs?watch=true')).status, 422, 'so is the watch of every run');
  const w = await watch(t, app, `/api/runs?watch=true&${NARROW}`);
  try {
    const name = (e: WatchEvent) => (e.type === 'BOOKMARK' ? '' : e.object.metadata.name);
    await w.wait(() => w.events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK');
    const initial = w.events.slice(
      0,
      w.events.findIndex((e) => e.type === 'BOOKMARK'),
    );
    assert.ok(
      initial.every((e) => e.type === 'ADDED'),
      'the initial state is ADDED',
    );
    assert.deepEqual(
      initial.map(name).sort((a, b) => a.localeCompare(b)),
      ['b-asks', 'b-moves'],
    );
    standIn().settle('b-moves-write', 'succeeded', { startedAt: at(30), spawnedAt: at(30), endedAt: at(40), exitCode: 0, closeout: DONE });
    await app.request('/api/runs?limit=1');
    await w.wait(() => w.events.some((e) => e.type === 'DELETED' && name(e) === 'b-moves'), 'b-moves DELETED');
  } finally {
    await w.stop();
  }
});
