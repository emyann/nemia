/**
 * The watches of the runs on a store whose full list is past the app's answer bound (`AnswerBound`), which refuses the list 422. A watch
 * of every run answers all the same, reading shorter pages, and reads a change by the runs it names; one run longer than the bound by
 * itself refuses the watch, before a stream or, where only the stream could meet it, on the next watch. And the watch narrowed to the
 * runs not finished (`?watch=true&fieldSelector=status.state!%3Dfinished`), which a run that finishes leaves DELETED. Each bound is
 * measured from the store's own answers.
 */
import { root } from '../../test/harness.ts';
import { test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { StatementSync } from 'node:sqlite';
import { Effect, Layer, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { dropRun, dropRunStatus, keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { Status, WatchedObject, watchEventOf } from 'objects';
import { AnswerBound, Beats } from '../layer.ts';
import { appOver, beforeEachTest, eachTest, engineFor } from '../../test/placed.ts';
import { until, type Waiter } from '../../test/waits.ts';
import { WatchPage } from './watch.ts';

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

/** A folder run of one step, created at `created`, briefed `brief`. */
function aRun(id: string, created: string, brief = `List ${id}.`) {
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', id, 'work'),
      brief,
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

/** The name of the object an event is of, none for a BOOKMARK. */
const name = (e: WatchEvent) => (e.type === 'BOOKMARK' ? '' : e.object.metadata.name);

/** The runs the store holds as a test begins, by name. */
const EVERY = ['b-asks', 'b-fifth', 'b-first', 'b-fourth', 'b-moves', 'b-second', 'b-third'];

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
  return { events, stop, read, wait: (ok: () => boolean, what: string) => until(t, ok, what, { everyMs: 20 }) };
}

/** The events a watch sent before its first BOOKMARK. */
const stateOf = (events: readonly WatchEvent[]) =>
  events.slice(
    0,
    events.findIndex((e) => e.type === 'BOOKMARK'),
  );

/** The app at the bound `bound`, its watches read every 50 ms. */
const bounded = (bound: number, ...more: Layer.Layer<never>[]) =>
  appOver(
    standIn(),
    stand(),
    Layer.succeed(AnswerBound)(bound),
    Layer.succeed(Beats)({ ...Beats.defaultValue(), feed: '50 millis', watch: '50 millis' }),
    ...more,
  );

/** The bound of a store where a page of two of its runs or so is answered and one of all of them is not. */
const twoRuns = async () => {
  const open = appOver(standIn(), stand());
  const res = await open.request('/api/runs?limit=500');
  const { items } = (await res.json()) as { items: object[] };
  assert.equal(items.length, EVERY.length);
  return Math.max(...items.map((run) => JSON.stringify(run).length)) * 2;
};

/** The run `id` finished, and the controller's pass taken by a list that reads no run. */
const finishes = async (app: ReturnType<typeof appOver>, id: string) => {
  standIn().settle(`${id}-write`, 'succeeded', { startedAt: at(30), spawnedAt: at(30), endedAt: at(40), exitCode: 0, closeout: DONE });
  await app.request('/api/runs?limit=1&labelSelector=no%3Dsuch');
};

/** The names of the runs whose status the lists read off their rows from now on, one for each read, until the test is over. */
const statusesRead = (t: TestContext) => {
  const names: string[] = [];
  const all = vi.spyOn(StatementSync.prototype, 'all');
  t.onTestFinished(() => all.mockRestore());
  return () => {
    names.length = 0;
    for (const { value } of all.mock.results)
      for (const row of Array.isArray(value) ? value : [])
        if ('run_namespace' in row && 'owes' in row && 'status' in row) names.push(String(row.name));
    return names;
  };
};

/** The causes of a refusal. */
const causesOf = async (res: Response) => Schema.decodeUnknownSync(Status)(await res.json()).details?.causes?.map((c) => c.reason);

test('a watch of every run answers on a store whose list is past the bound: each run ADDED once, a BOOKMARK, then a run that finishes MODIFIED', async (t: TestContext &
  Waiter) => {
  const app = bounded(await twoRuns());
  assert.equal((await app.request('/api/runs?limit=500')).status, 422, 'the list is past the bound');
  const w = await watch(t, app, '/api/runs?watch=true');
  try {
    await w.wait(() => w.events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK');
    assert.deepEqual(
      stateOf(w.events).map((e) => `${e.type} ${name(e)}`),
      EVERY.map((id) => `ADDED ${id}`),
    );
    const read = statusesRead(t);
    await finishes(app, 'b-moves');
    await w.wait(() => w.events.some((e) => e.type === 'MODIFIED' && name(e) === 'b-moves'), 'b-moves MODIFIED');
    assert.deepEqual([...new Set(read())], ['b-moves'], 'the change is read by the run it names, no other status decoded');
  } finally {
    await w.stop();
  }
});

test('a watch of every run from a revision answers on a store past the bound, and sends the run changed since alone', async (t: TestContext &
  Waiter) => {
  const app = bounded(await twoRuns());
  const listed = (await (await app.request('/api/runs?limit=1')).json()) as { metadata: { resourceVersion: string } };
  await finishes(app, 'b-moves');
  const read = statusesRead(t);
  const w = await watch(t, app, `/api/runs?watch=true&resourceVersion=${listed.metadata.resourceVersion}`);
  try {
    await w.wait(() => w.events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK');
    assert.deepEqual(
      stateOf(w.events).map((e) => `${e.type} ${name(e)}`),
      ['MODIFIED b-moves'],
    );
    assert.deepEqual([...new Set(read())], ['b-moves']);
  } finally {
    await w.stop();
  }
});

test('a run relabelled out of the selector of a watch is read by its name, kept out by the selector, and arrives DELETED', async (t: TestContext &
  Waiter) => {
  const app = bounded(await twoRuns());
  const label = async (edit: string) => {
    const res = await app.request('/api/namespaces/default/runs/b-asks/labels', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ labels: [edit] }),
    });
    assert.equal(res.status, 200, await res.text());
  };
  await label('team=core');
  const w = await watch(t, app, '/api/runs?watch=true&labelSelector=team%3Dcore');
  try {
    await w.wait(() => w.events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK');
    assert.deepEqual(stateOf(w.events).map(name), ['b-asks']);
    await label('team-');
    await finishes(app, 'b-moves');
    await w.wait(() => w.events.some((e) => e.type === 'DELETED' && name(e) === 'b-asks'), 'b-asks DELETED');
    assert.ok(!w.events.some((e) => name(e) === 'b-moves'), 'a run the selector never took is not sent');
  } finally {
    await w.stop();
  }
});

/** The run `id` made `length` characters longer than the others, gone with the test. */
const longRun = (t: TestContext, id: string, length: number) => {
  journalled(`${id}-write`, at(1), { to: at(21), closeout: DONE });
  aRun(id, at(1), 'x'.repeat(length));
  t.onTestFinished(() => {
    dropRun(root, id);
    dropRunStatus(root, id);
  });
};

test('a run longer than the bound by itself refuses a watch of every run 422 where it is the first one', async (t: TestContext &
  Waiter) => {
  const bound = await twoRuns();
  longRun(t, 'a-long', bound);
  const res = await bounded(bound).request('/api/runs?watch=true');
  assert.equal(res.status, 422);
  assert.deepEqual(await causesOf(res), ['AnswerTooLong']);
});

test('a run longer than the bound past the first page ends the stream with no BOOKMARK, and the watch opened again is refused 422 until it fits', async (t: TestContext &
  Waiter) => {
  const bound = await twoRuns();
  longRun(t, 'b-long', bound);
  const app = bounded(bound);
  const w = await watch(t, app, '/api/runs?watch=true');
  await w.read;
  assert.deepEqual(w.events.map(name), ['b-asks', 'b-fifth', 'b-first', 'b-fourth'], 'the runs before it, and no BOOKMARK');
  for (const again of ['a reader that opens it again', 'and again']) {
    const res = await app.request('/api/runs?watch=true');
    assert.equal(res.status, 422, again);
    assert.deepEqual(await causesOf(res), ['AnswerTooLong']);
  }
  const narrowed = await watch(t, app, `/api/runs?watch=true&${NARROW}`);
  await narrowed.stop();
  aRun('b-long', at(1));
  const fits = await watch(t, app, '/api/runs?watch=true');
  try {
    await fits.wait(() => fits.events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK once the run fits');
    assert.equal(stateOf(fits.events).length, EVERY.length + 1);
  } finally {
    await fits.stop();
  }
});

test('a selector the list refuses is the 422 of a watch, before any stream', async () => {
  const res = await bounded(await twoRuns()).request('/api/runs?watch=true&fieldSelector=nope%3D1');
  assert.equal(res.status, 422);
  assert.deepEqual(await causesOf(res), ['FieldValueNotSupported']);
});

test('a watch whose reader is gone while its first state is sent reads no page after', async (t: TestContext & Waiter) => {
  const app = bounded(await twoRuns(), Layer.succeed(WatchPage)(1));
  const read = statusesRead(t);
  const gone = new AbortController();
  const res = await app.request('/api/runs?watch=true', { signal: gone.signal });
  const reader = res.body?.getReader();
  await reader?.read();
  gone.abort();
  await reader?.cancel();
  const whole = await watch(t, app, '/api/runs?watch=true');
  await whole.wait(() => whole.events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK of the next watch');
  await whole.stop();
  assert.ok(read().length < 2 * EVERY.length, 'the pages left were read by the second watch alone');
});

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
  const w = await watch(t, app, `/api/runs?watch=true&${NARROW}`);
  try {
    await w.wait(() => w.events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK');
    const initial = stateOf(w.events);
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
