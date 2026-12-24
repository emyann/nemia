/**
 * The status columns of the runs' rows (`runStatusesWritten`, `runStatusesHeld`): the first observation of a run writes its row, the same
 * again keeps it so the head stands, a status that moved updates it, a run with no row is passed over, a run left unjudged is recorded as
 * so, and a status past what a record holds is recorded as a run left unjudged while the others are written as they are. A run removed
 * while the statuses are written is passed over too, and costs no other run its status.
 */
import { test, vi } from 'vitest';
import { scratch } from 'test-kit/scratch';
import assert from 'node:assert/strict';
import { Effect, PubSub } from 'effect';
import { StoreWrites } from '../pace/pace.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING } from '../keyspace/keyspace.store.ts';
import { runKey, runStatusKey } from '../runs/run-keys.ts';
import { dropRun, plantRun } from '../../testing.ts';
import type { StatusDoc, StatusRecord } from './run-status.ts';
import { recordIn, runRowOf, runStatusesHeld, runStatusesWritten } from './run-status.store.ts';

/** A store of its own, and the programs run in it. */
const stored = () => {
  const home = scratch('nemia-run-status-');
  const run = <A, E>(effect: Effect.Effect<A, E, StoreRoot>) => Effect.runPromise(effect.pipe(Effect.provide(StoreRoot.layer(home))));
  const keyspace = () => run(keyspaceAt(keyspaceFile(home)));
  const head = () => run(Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) => k.head));
  const text = (id: string) =>
    run(
      Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) =>
        k.rows.all<{ readonly status: string | null }>('SELECT status FROM runs WHERE name = ?', [id]),
      ),
    ).then((r) => r[0]?.status ?? undefined);
  const planted = (ids: Iterable<string>) => {
    for (const id of ids) plantRun(home, id, '{}');
  };
  const columns = (id: string) =>
    run(
      Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) =>
        k.rows.all<{ readonly stamp_revision: number; readonly open: number; readonly revision: number }>(
          'SELECT stamp_revision, open, revision FROM runs WHERE name = ?',
          [id],
        ),
      ),
    ).then((r) => r[0]);
  const labels = (id: string) =>
    run(
      Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) =>
        k.rows.all<{ readonly key: string; readonly value: string }>(
          "SELECT key, value FROM labels WHERE kind = 'runs' AND name = ? ORDER BY key",
          [id],
        ),
      ),
    ).then((rows) => rows.map((row) => ({ key: row.key, value: row.value })));
  const dropped = (id: string) => dropRun(home, id);
  return { run, head, keyspace, text, planted, columns, labels, dropped };
};

const metadata = {
  name: 'aaaa',
  namespace: 'default',
  creationTimestamp: '2026-10-14T09:30:00.000Z',
  labels: { workflow: 'w', factory: 'default' },
};

/** The record of a run in `phase`, its status as long as `padding` says. */
const recordOf = (phase: string, padding = '') => {
  const read = recordIn(JSON.stringify({ metadata, spec: { steps: [] }, status: { phase, state: 'finished', padding } }));
  assert.ok(read !== null && 'status' in read);
  return read satisfies StatusRecord;
};

/** The record of a finished run started from the card `idea` by a node of the run `parent`, its status as long as `padding` says. */
const cardRecordOf = (padding: string) => {
  const read = recordIn(
    JSON.stringify({
      metadata,
      spec: { steps: [], from: { inbox: 'idea' }, startedBy: { run: 'parent', node: 'build' } },
      status: { phase: 'succeeded', state: 'finished', padding },
    }),
  );
  assert.ok(read !== null && 'status' in read);
  return read satisfies StatusRecord;
};

/** `n` runs' statuses, by id. */
const manyRecords = (n: number, phase = 'running') =>
  new Map<string, StatusDoc>(Array.from({ length: n }, (_, i) => [`run${i}`, recordOf(phase)] as const));

test('a first observation writes the row, the same again keeps it, a moved status updates it, a run with no row is passed over', async () => {
  const s = stored();
  s.planted(['aaaa']);
  await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]])));
  const created = (await s.run(runStatusesHeld())).get('aaaa');
  assert.ok(created !== undefined, 'the run is recorded');
  const head = await s.head();
  assert.equal(await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]]))), 0, 'nothing observed anew is written');
  assert.equal(await s.head(), head, 'the head stands');
  await s.run(runStatusesWritten(new Map([['aaaa', recordOf('finished')]])));
  const updated = (await s.run(runStatusesHeld())).get('aaaa');
  assert.ok(updated !== undefined && updated.revision > created.revision, 'a moved status is one write');
  assert.equal(
    await s.run(runStatusesWritten(new Map([['gone', recordOf('running')]]))),
    0,
    'a run the store has no row of is passed over',
  );
  assert.equal((await s.run(runStatusesHeld())).has('gone'), false);
});

/** `docs`, which the writer walks once it has read which runs have a row and before it writes any: `between` is done as the walk starts. */
class WalkedAfter extends Map<string, StatusDoc> {
  readonly between: () => void;
  constructor(docs: readonly (readonly [string, StatusDoc])[], between: () => void) {
    super(docs);
    this.between = between;
  }
  override [Symbol.iterator]() {
    this.between();
    return super[Symbol.iterator]();
  }
}

test('a run removed between the read of its row and the write is passed over, and the others are written', async () => {
  const s = stored();
  s.planted(['aaaa', 'gone', 'zzzz']);
  const observed = new WalkedAfter(
    ['aaaa', 'gone', 'zzzz'].map((id) => [id, recordOf('running')] as const),
    () => s.dropped('gone'),
  );
  assert.equal(await s.run(runStatusesWritten(observed)), 2, 'the two runs still there are written');
  assert.deepEqual([...(await s.run(runStatusesHeld())).keys()].sort(), ['aaaa', 'zzzz']);
  assert.equal(await s.columns('gone'), undefined, 'no row is made again of the run removed');
  assert.deepEqual(await s.labels('gone'), [], 'and no label is left of it');
});

test('a run with a row that the pass did not observe is left as it is, with the observed one written', async () => {
  const s = stored();
  s.planted(['aaaa', 'bbbb']);
  assert.equal(await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]]))), 1, 'only the observed run is written');
  const held = await s.run(runStatusesHeld());
  assert.equal(held.has('aaaa'), true);
  assert.equal(held.has('bbbb'), false, 'the run no one observed has no status written');
});

test("a status is written beside the row without moving the run's stamps or opening it, and its labels with it", async () => {
  const s = stored();
  s.planted(['aaaa']);
  const before = await s.columns('aaaa');
  await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]])));
  const after = await s.columns('aaaa');
  assert.ok(before !== undefined && after !== undefined && after.revision > before.revision, 'the row moves');
  assert.equal(after.stamp_revision, before.stamp_revision, 'the stamp stands');
  assert.equal(after.open, before.open, 'a status opens nothing');
  assert.deepEqual(await s.labels('aaaa'), [
    { key: 'factory', value: 'default' },
    { key: 'workflow', value: 'w' },
  ]);
});

test('a status past what a record holds is recorded as a run left unjudged, and the others are written as they are', async () => {
  const s = stored();
  s.planted(['big', 'small', 'card']);
  await s.run(
    runStatusesWritten(
      new Map([
        ['big', recordOf('running', 'x'.repeat(RECORD_CEILING))],
        ['small', recordOf('running')],
        ['card', cardRecordOf('x'.repeat(RECORD_CEILING))],
      ]),
    ),
  );
  assert.deepEqual([...(await s.run(runStatusesHeld())).keys()], ['small']);
  const left = recordIn((await s.text('big')) ?? '');
  assert.ok(left !== null && 'unjudged' in left, 'the oversize run is recorded as left unjudged');
  assert.equal(left.phase, 'running', 'and keeps its phase');
  const cardLeft = recordIn((await s.text('card')) ?? '');
  assert.ok(cardLeft !== null && 'unjudged' in cardLeft, 'a finished run started from a card is recorded as left unjudged too');
  assert.deepEqual(
    [cardLeft.from, cardLeft.startedBy, cardLeft.phase],
    [{ inbox: 'idea' }, { run: 'parent', node: 'build' }, 'succeeded'],
    'and keeps its card, the run that started it and the phase it ended in',
  );
  const head = await s.head();
  await s.run(runStatusesWritten(new Map([['big', recordOf('running', 'x'.repeat(RECORD_CEILING))]])));
  assert.equal(await s.head(), head, 'and observed again it is no new write');
});

test('a run left unjudged is recorded with its words and state, and recorded again it is kept', async () => {
  const s = stored();
  s.planted(['aaaa']);
  const left = { metadata, unjudged: { error: 'a journal does not read', steps: [], state: 'inFlight' } } satisfies StatusDoc;
  assert.equal(await s.run(runStatusesWritten(new Map([['aaaa', left]]))), 1);
  const read = recordIn((await s.text('aaaa')) ?? '');
  assert.ok(read !== null && 'unjudged' in read && read.unjudged.state === 'inFlight');
  assert.equal(await s.run(runStatusesWritten(new Map([['aaaa', left]]))), 0);
  assert.equal((await s.run(runStatusesHeld())).size, 0, 'a held status is a judged one');
});

test('statuses observed again are not written', async () => {
  const s = stored();
  const observed = manyRecords(5);
  s.planted(observed.keys());
  await s.run(runStatusesWritten(observed));
  const keyspace = await s.keyspace();
  const within = vi.spyOn(keyspace, 'within');
  assert.equal(await s.run(runStatusesWritten(observed)), 0);
  assert.equal(within.mock.calls.length, 0, 'nothing is written');
  within.mockRestore();
});

test('a moved status is written and the others are left at their revision', async () => {
  const s = stored();
  s.planted(manyRecords(3).keys());
  await s.run(runStatusesWritten(manyRecords(3)));
  const before = await s.run(runStatusesHeld());
  assert.equal(await s.run(runStatusesWritten(new Map([...manyRecords(3), ['run0', recordOf('finished')]]))), 1);
  const after = await s.run(runStatusesHeld());
  assert.equal(after.get('run1')?.revision, before.get('run1')?.revision, 'the run that did not move is untouched');
  assert.equal(after.get('run0')?.record.status.phase, 'finished');
});

test('statuses read for some runs are read for those alone', async () => {
  const s = stored();
  s.planted(manyRecords(50).keys());
  await s.run(runStatusesWritten(manyRecords(50)));
  const held = await s.run(runStatusesHeld(['run1', 'run2']));
  assert.deepEqual([...held.keys()].sort(), ['run1', 'run2']);
});

test("a status write is announced under the run's status key and never under its record's, so the run controller does not wake on its own write", async () => {
  const s = stored();
  s.planted(['aaaa']);
  const hub = Effect.runSync(PubSub.sliding<string>(64));
  const names = await s.run(
    Effect.scoped(
      Effect.gen(function* () {
        const sub = yield* PubSub.subscribe(hub);
        yield* runStatusesWritten(new Map([['aaaa', recordOf('running')]]));
        return yield* PubSub.takeBetween(sub, 0, 100);
      }),
    ).pipe(Effect.provideService(StoreWrites, hub)),
  );
  assert.deepEqual(names, [runStatusKey('aaaa')]);
  assert.notEqual(runStatusKey('aaaa'), runKey('aaaa'));
});

test('a run read alone has its revision, and the wall time and clock its record holds only where the controller recorded them', async () => {
  const s = stored();
  s.planted(['aaaa']);
  assert.equal(await s.run(runRowOf('nobody', 0)), undefined, 'no row, no read');
  const before = await s.run(runRowOf('aaaa', 0));
  assert.ok(before !== undefined);
  assert.deepEqual(before.timed, {}, 'a run not yet observed has no clock');
  const clock = { wallMs: 90, waiting: 10, working: 80 };
  const finished = recordIn(
    JSON.stringify({ metadata, spec: { steps: [] }, status: { phase: 'succeeded', state: 'finished', wallMs: 90, clock } }),
  );
  assert.ok(finished !== null && 'status' in finished);
  await s.run(runStatusesWritten(new Map([['aaaa', finished]])));
  const after = await s.run(runRowOf('aaaa', 5000));
  assert.ok(after !== undefined && after.revision > before.revision);
  assert.deepEqual(after.timed, { wallMs: 90, clock });
});
