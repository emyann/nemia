/**
 * The serving memory of the runs' observed status (`status-cache.verb.ts`): filled once by a list of the prefix, then followed — a
 * record written after the fill is in it once the write has woken the loop, one written by a process that wakes nothing after the
 * backstop —, a delete is remembered for a watch to say, and a replay from a revision it no longer holds, or from one it has not reached,
 * is refused. On a store of its own, written through the controller's writer (`runStatusesWritten`), over the real clock: each wait is
 * for the cache to hold what was written.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Layer, ManagedRuntime } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { steeredClock } from '../../test/steered.ts';
import { StoreRoot } from '../config/root.store.ts';
import { storeWritesLayer } from '../pace/pace.store.ts';
import { recordIn, runStatusesWritten } from './run-status.store.ts';
import type { StatusDoc } from './run-status.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { RUNSTATUS_PREFIX } from '../runs/run-keys.ts';
import { Effect } from 'effect';
import { plantRecord, runKey, keepSteps } from '../../testing.ts';
import { statusRowOf } from './status-cache.ts';
import { cacheOf, statusCacheLayer, statusHead, statusReplay, statusSnapshot, tombstoned } from './status-cache.verb.ts';

/** A cache over a store of its own, as a process that serves has one: `woken` says whether the store's writes wake it (a hub). */
const served = (backstop: '1 hour' | '100 millis', woken: boolean) => {
  const home = scratch('nemia-status-cache-');
  const clock = steeredClock();
  const layer = Layer.mergeAll(StoreRoot.layer(home), statusCacheLayer(backstop), clock.layer, ...(woken ? [storeWritesLayer()] : []));
  const runtime = ManagedRuntime.make(layer);
  const doc = (name: string, state: string) => {
    const read = recordIn(
      JSON.stringify({
        metadata: {
          name,
          namespace: 'default',
          creationTimestamp: '2026-10-14T09:30:00.000Z',
          labels: { workflow: 'w', factory: 'default' },
        },
        spec: { steps: [] },
        status: { phase: 'running', state },
      }),
    );
    assert.ok(read !== null);
    return read satisfies StatusDoc;
  };
  return {
    home,
    runtime,
    clock,
    doc,
    write: (...docs: [string, StatusDoc][]) => runtime.runPromise(runStatusesWritten(new Map(docs))),
    remove: (id: string) => runtime.runPromise(runStatusesWritten(new Map(), new Set([id]))),
    ids: async () => [...(await runtime.runPromise(statusSnapshot())).entries.keys()].sort(),
  };
};

test('a record written after the fill is in the cache once the write woke its loop, with no backstop to read it', WAITED, async (t) => {
  const s = served('1 hour', true);
  await s.write(['aaaa', s.doc('aaaa', 'waiting')]);
  assert.deepEqual(await s.ids(), ['aaaa'], 'the fill holds what the store held');
  await until(t, () => s.clock.asked.includes(3_600_000), 'the loop rests until its backstop or a write', { bell: s.clock.bell });
  await s.write(['bbbb', s.doc('bbbb', 'inFlight')]);
  await until(t, () => s.clock.asked.includes(1000), 'the write woke the loop, which keeps the floor between two passes', {
    bell: s.clock.bell,
  });
  await s.clock.adjust('1 second');
  await until(t, async () => (await s.ids()).includes('bbbb'), 'the record written after the fill is in the cache', { everyMs: 20 });
  const { entries } = await s.runtime.runPromise(statusSnapshot());
  assert.equal(entries.get('bbbb')?.row.state, 'inFlight');
  await s.runtime.dispose();
});

test('a record written by a process that wakes nothing is read at the backstop', WAITED, async (t) => {
  const s = served('100 millis', false);
  await s.write(['aaaa', s.doc('aaaa', 'waiting')]);
  assert.deepEqual(await s.ids(), ['aaaa']);
  await until(t, () => s.clock.asked.includes(100), 'the loop rests until its backstop', { bell: s.clock.bell });
  const before = await s.runtime.runPromise(statusHead());
  await s.write(['aaaa', s.doc('aaaa', 'finished')], ['cccc', s.doc('cccc', 'waiting')]);
  await s.clock.adjust('100 millis');
  await until(t, async () => (await s.ids()).includes('cccc'), 'the backstop read the write', { everyMs: 20 });
  const { entries } = await s.runtime.runPromise(statusSnapshot());
  assert.equal(entries.get('aaaa')?.row.state, 'finished', 'a record moved is the newer one');
  const replay = await s.runtime.runPromise(statusReplay(before));
  assert.ok('changes' in replay);
  assert.deepEqual(
    replay.changes.map((c) => [c.name, c.change]),
    [
      ['aaaa', 'MODIFIED'],
      ['cccc', 'ADDED'],
    ],
    'a watch from before is sent the run moved and the run made',
  );
  await s.runtime.dispose();
});

test('a delete is remembered: a watch resumed from before it is told the run is deleted', WAITED, async (t) => {
  const s = served('100 millis', false);
  await s.write(['aaaa', s.doc('aaaa', 'waiting')]);
  await s.ids();
  const before = await s.runtime.runPromise(statusHead());
  await until(t, () => s.clock.asked.includes(100), 'the loop rests until its backstop', { bell: s.clock.bell });
  await s.remove('aaaa');
  await s.clock.adjust('100 millis');
  await until(t, async () => !(await s.ids()).includes('aaaa'), 'the cache dropped the run', { everyMs: 20 });
  const replay = await s.runtime.runPromise(statusReplay(before));
  assert.ok('changes' in replay);
  assert.deepEqual(
    replay.changes.map((c) => [c.name, c.change]),
    [['aaaa', 'DELETED']],
  );
  await s.runtime.dispose();
});

test('a replay from a revision before what the cache holds is refused gone, and one past its head ahead', WAITED, async () => {
  const s = served('1 hour', false);
  await s.write(['aaaa', s.doc('aaaa', 'waiting')]);
  const head = await s.runtime.runPromise(statusHead());
  const gone = await s.runtime.runPromise(statusReplay(0));
  assert.deepEqual(gone, { refused: 'gone' });
  const ahead = await s.runtime.runPromise(statusReplay(head + 100));
  assert.deepEqual(ahead, { refused: 'ahead' });
  const here = await s.runtime.runPromise(statusReplay(head));
  assert.ok('changes' in here && here.changes.length === 0, 'from its head, nothing has changed');
  await s.runtime.dispose();
});

test('a record written before records held metadata, of a run the store no longer has, is left out of the fill', WAITED, async () => {
  const s = served('1 hour', false);
  await s.write(['aaaa', s.doc('aaaa', 'waiting')]);
  await s.runtime.runPromise(
    Effect.gen(function* () {
      const keyspace = yield* keyspaceAt(keyspaceFile(yield* StoreRoot));
      yield* keyspace.write(`${RUNSTATUS_PREFIX}zzzz`, {
        verb: 'create',
        expected: null,
        value: JSON.stringify({ spec: { steps: [] }, status: { phase: 'running', state: 'waiting' } }),
      });
    }),
  );
  assert.deepEqual(await s.ids(), ['aaaa'], 'the legacy record has no run to take its metadata from, so it is not served');
  await s.runtime.dispose();
});

test(
  'reads asked together before the fill ends wait for it and each answers every run, over more records than one page of the fill',
  WAITED,
  async () => {
    const s = served('1 hour', false);
    const runs = Array.from({ length: 600 }, (_, n) => `r${String(n).padStart(4, '0')}`);
    await s.write(...runs.map((id) => [id, s.doc(id, 'waiting')] as [string, StatusDoc]));
    const [first, second] = await Promise.all([s.ids(), s.ids()]);
    assert.deepEqual(first, runs);
    assert.deepEqual(second, runs);
    await s.runtime.dispose();
  },
);

const METADATA = { name: 'aaaa', namespace: 'default', creationTimestamp: '2026-10-14T09:30:00.000Z', labels: {} };

test('a row holds the card a run was started from, the run that started it and its phase, off a status and off a run left unjudged', () => {
  const started = { run: 'parent', node: 'build' };
  const status = recordIn(
    JSON.stringify({
      metadata: METADATA,
      spec: { steps: [], from: { inbox: 'idea' }, startedBy: started },
      status: { phase: 'succeeded', state: 'finished' },
    }),
  );
  assert.ok(status !== null);
  assert.deepEqual(
    [statusRowOf(status, 2, 1).from, statusRowOf(status, 2, 1).startedBy, statusRowOf(status, 2, 1).phase],
    ['idea', started, 'succeeded'],
  );
  const bare = recordIn(
    JSON.stringify({ metadata: METADATA, spec: { steps: [], from: null }, status: { phase: 'running', state: 'waiting' } }),
  );
  assert.ok(bare !== null);
  assert.deepEqual([statusRowOf(bare, 2, 1).from, statusRowOf(bare, 2, 1).startedBy], [null, null]);
  const left = recordIn(
    JSON.stringify({
      metadata: METADATA,
      from: { inbox: 'idea' },
      startedBy: started,
      phase: 'running',
      unjudged: { error: 'e', steps: [], state: 'inFlight' },
    }),
  );
  assert.ok(left !== null);
  assert.deepEqual(
    [statusRowOf(left, 2, 1).from, statusRowOf(left, 2, 1).startedBy, statusRowOf(left, 2, 1).phase],
    ['idea', started, 'running'],
  );
  const old = recordIn(JSON.stringify({ metadata: METADATA, unjudged: { error: 'e', steps: [], state: 'inFlight' } }));
  assert.ok(old !== null);
  assert.deepEqual([statusRowOf(old, 2, 1).from, statusRowOf(old, 2, 1).phase], [null, null], 'an old record says no phase');
});

test(
  'a run left unjudged by a record written before records kept the card links is given them from its run, once, at the fill',
  WAITED,
  async () => {
    const s = served('1 hour', false);
    plantRecord(
      s.home,
      runKey('zzzz'),
      JSON.stringify({
        id: 'zzzz',
        repo: '/code/app',
        workspace: '/code/app',
        baseRef: 'abc',
        branch: 'main',
        isolate: true,
        brief: 'b',
        workflowDir: '/none',
        createdAt: '2026-11-04T06:00:00.000Z',
        stepsFiles: keepSteps(s.home, []),
        steps: {},
        from: { inbox: 'idea' },
      }),
    );
    await s.runtime.runPromise(
      Effect.gen(function* () {
        const keyspace = yield* keyspaceAt(keyspaceFile(yield* StoreRoot));
        yield* keyspace.write(`${RUNSTATUS_PREFIX}zzzz`, {
          verb: 'create',
          expected: null,
          value: JSON.stringify({ metadata: { ...METADATA, name: 'zzzz' }, unjudged: { error: 'e', steps: [], state: 'inFlight' } }),
        });
      }),
    );
    const { entries } = await s.runtime.runPromise(statusSnapshot());
    assert.deepEqual([entries.get('zzzz')?.row.from, entries.get('zzzz')?.row.phase], ['idea', null]);
    await s.runtime.dispose();
  },
);

test('deletes are remembered up to a cap, and the floor rises past the oldest one forgotten, so a replay below it is refused', () => {
  const cache = cacheOf('1 hour');
  const cap = 4096;
  for (let n = 1; n <= cap + 1; n++) tombstoned(cache, `r${n}`, { revision: n, createRevision: 1, was: '' });
  assert.equal(cache.tombstones.size, cap, 'the oldest is forgotten');
  assert.equal(cache.tombstones.has('r1'), false);
  assert.equal(cache.floor, 1, 'the floor is at the revision of the delete forgotten');
});
