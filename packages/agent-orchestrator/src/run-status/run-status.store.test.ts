/**
 * The keyspace's records of runs' observed status (`runStatusesWritten`, `runStatusesHeld`): the first observation of a run creates its
 * record, the same again keeps it so the head stands, a status that moved updates it, a run no longer observed deletes it, and a status
 * past what a record holds is left unwritten while the others are written.
 */
import { test, vi } from 'vitest';
import { scratch } from 'test-kit/scratch';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING } from '../keyspace/keyspace.store.ts';
import type { StatusRecord } from './run-status.ts';
import { recordIn, runStatusesHeld, runStatusesWritten, runStatusRows, StatusIndex, type StatusRow } from './run-status.store.ts';

/** A store of its own, and the programs run in it. */
const stored = () => {
  const home = scratch('nemia-run-status-');
  const run = <A, E>(effect: Effect.Effect<A, E, StoreRoot>) => Effect.runPromise(effect.pipe(Effect.provide(StoreRoot.layer(home))));
  const keyspace = () => run(keyspaceAt(keyspaceFile(home)));
  const head = () => run(Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) => k.head));
  return { run, head, keyspace };
};

/** The record of a run in `phase`, its status as long as `padding` says. */
const recordOf = (phase: string, padding = '') => {
  const read = recordIn(JSON.stringify({ spec: { steps: [] }, status: { phase, state: 'finished', padding } }));
  assert.ok(read !== null);
  return read satisfies StatusRecord;
};

test('a first observation creates the record, the same again keeps it, a moved status updates it, a run gone deletes it', async () => {
  const s = stored();
  await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]])));
  const created = (await s.run(runStatusesHeld())).get('aaaa');
  assert.ok(created !== undefined, 'the run is recorded');
  const head = await s.head();
  assert.equal((await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]])))).written, 0, 'nothing observed anew is written');
  assert.equal(await s.head(), head, 'the head stands');
  await s.run(runStatusesWritten(new Map([['aaaa', recordOf('finished')]])));
  const updated = (await s.run(runStatusesHeld())).get('aaaa');
  assert.ok(updated !== undefined && updated.revision > created.revision, 'a moved status is one write');
  await s.run(runStatusesWritten(new Map()));
  assert.equal((await s.run(runStatusesHeld())).size, 0, 'a run no longer observed has no record');
});

test('a status past what a record holds is left unwritten, and the others are written', async () => {
  const s = stored();
  const huge = recordOf('running', 'x'.repeat(RECORD_CEILING));
  await s.run(
    runStatusesWritten(
      new Map([
        ['big', huge],
        ['small', recordOf('running')],
      ]),
    ),
  );
  const held = await s.run(runStatusesHeld());
  assert.deepEqual([...held.keys()], ['small']);
});

/** `n` runs' statuses, by id. */
const manyRecords = (n: number, phase = 'running') => new Map(Array.from({ length: n }, (_, i) => [`run${i}`, recordOf(phase)] as const));

test('statuses observed again at rest are neither listed, read nor written', async () => {
  const s = stored();
  const index = new Map<string, StatusRow>();
  const write = (observed: ReadonlyMap<string, StatusRecord>, kept?: ReadonlySet<string>) =>
    s.run(runStatusesWritten(observed, kept).pipe(Effect.provideService(StatusIndex, index)));
  const observed = manyRecords(50);
  assert.equal((await write(observed)).written, 50);
  const keyspace = await s.keyspace();
  const get = vi.spyOn(keyspace, 'get');
  const list = vi.spyOn(keyspace, 'list');
  const txn = vi.spyOn(keyspace, 'txn');
  assert.equal((await write(observed)).written, 0);
  assert.equal(get.mock.calls.length, 0, 'no record is read');
  assert.equal(list.mock.calls.length, 0, 'no prefix is listed');
  assert.equal(txn.mock.calls.length, 0, 'nothing is written');
  get.mockRestore();
  list.mockRestore();
  txn.mockRestore();
});

test('a process with no index reads the records it compares, once each, and writes none that did not move', async () => {
  const s = stored();
  const observed = manyRecords(5);
  await s.run(runStatusesWritten(observed));
  const keyspace = await s.keyspace();
  const get = vi.spyOn(keyspace, 'get');
  assert.equal((await s.run(runStatusesWritten(observed))).written, 0);
  assert.equal(get.mock.calls.length, 5);
  get.mockRestore();
});

test('a kept run is left as recorded, a run neither observed nor kept is deleted, and one that moved is written', async () => {
  const s = stored();
  await s.run(runStatusesWritten(manyRecords(3)));
  const before = await s.run(runStatusesHeld());
  const { written } = await s.run(runStatusesWritten(new Map([['run0', recordOf('finished')]]), new Set(['run1'])));
  assert.equal(written, 2);
  const after = await s.run(runStatusesHeld());
  assert.deepEqual([...after.keys()].sort(), ['run0', 'run1']);
  assert.equal(after.get('run1')?.revision, before.get('run1')?.revision, 'the kept run is untouched');
  assert.equal(after.get('run0')?.record.status.phase, 'finished');
});

test('the revisions a write returns are those the records stand at, a record that did not move included', async () => {
  const s = stored();
  const first = await s.run(runStatusesWritten(manyRecords(2)));
  const again = await s.run(runStatusesWritten(manyRecords(2)));
  const held = await s.run(runStatusesHeld());
  for (const id of ['run0', 'run1']) {
    assert.equal(first.revisions.get(id), held.get(id)?.revision);
    assert.equal(again.revisions.get(id), held.get(id)?.revision);
  }
});

test('records read for some runs are read for those alone, and a row is read once a revision', async () => {
  const s = stored();
  const index = new Map<string, StatusRow>();
  await s.run(runStatusesWritten(manyRecords(50)));
  const keyspace = await s.keyspace();
  const get = vi.spyOn(keyspace, 'get');
  const list = vi.spyOn(keyspace, 'list');
  const held = await s.run(runStatusesHeld(['run1', 'run2']));
  assert.deepEqual([...held.keys()].sort(), ['run1', 'run2']);
  assert.equal(get.mock.calls.length, 2);
  assert.equal(list.mock.calls.length, 0);
  get.mockClear();
  const rows = () => s.run(runStatusRows(manyRecords(50).keys()).pipe(Effect.provideService(StatusIndex, index)));
  assert.equal((await rows()).size, 50);
  assert.equal(get.mock.calls.length, 50);
  get.mockClear();
  assert.equal((await rows()).size, 50);
  assert.equal(get.mock.calls.length, 0, 'every row is held at its revision');
  await s.run(runStatusesWritten(new Map([...manyRecords(50), ['run3', recordOf('finished')]])));
  get.mockClear();
  const moved = await rows();
  assert.equal(get.mock.calls.length, 1, 'the one record that moved is read again');
  assert.equal(moved.get('run3')?.state, 'finished');
  get.mockRestore();
  list.mockRestore();
});
