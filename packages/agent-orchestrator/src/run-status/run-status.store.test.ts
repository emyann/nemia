/**
 * The keyspace's records of runs' observed status (`runStatusesWritten`, `runStatusesHeld`): the first observation of a run creates its
 * record, the same again keeps it so the head stands, a status that moved updates it, a run gone deletes it, a run left unjudged is
 * recorded as so, and a status past what a record holds is recorded as a run left unjudged while the others are written as they are.
 */
import { test, vi } from 'vitest';
import { scratch } from 'test-kit/scratch';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING } from '../keyspace/keyspace.store.ts';
import { runStatusKey } from '../runs/run-keys.ts';
import type { StatusDoc, StatusRecord } from './run-status.ts';
import { recordIn, runStatusesHeld, runStatusesWritten } from './run-status.store.ts';

/** A store of its own, and the programs run in it. */
const stored = () => {
  const home = scratch('nemia-run-status-');
  const run = <A, E>(effect: Effect.Effect<A, E, StoreRoot>) => Effect.runPromise(effect.pipe(Effect.provide(StoreRoot.layer(home))));
  const keyspace = () => run(keyspaceAt(keyspaceFile(home)));
  const head = () => run(Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) => k.head));
  const text = (id: string) => run(Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) => k.get(runStatusKey(id)))).then((r) => r?.value);
  return { run, head, keyspace, text };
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

test('a first observation creates the record, the same again keeps it, a moved status updates it, a run gone deletes it', async () => {
  const s = stored();
  await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]])));
  const created = (await s.run(runStatusesHeld())).get('aaaa');
  assert.ok(created !== undefined, 'the run is recorded');
  const head = await s.head();
  assert.equal(await s.run(runStatusesWritten(new Map([['aaaa', recordOf('running')]]))), 0, 'nothing observed anew is written');
  assert.equal(await s.head(), head, 'the head stands');
  await s.run(runStatusesWritten(new Map([['aaaa', recordOf('finished')]])));
  const updated = (await s.run(runStatusesHeld())).get('aaaa');
  assert.ok(updated !== undefined && updated.revision > created.revision, 'a moved status is one write');
  await s.run(runStatusesWritten(new Map(), new Set(['aaaa'])));
  assert.equal((await s.run(runStatusesHeld())).size, 0, 'a run the store no longer has leaves no record');
});

test('a status past what a record holds is recorded as a run left unjudged, and the others are written as they are', async () => {
  const s = stored();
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
  const left = { metadata, unjudged: { error: 'a journal does not read', steps: [], state: 'inFlight' } } satisfies StatusDoc;
  assert.equal(await s.run(runStatusesWritten(new Map([['aaaa', left]]))), 1);
  const read = recordIn((await s.text('aaaa')) ?? '');
  assert.ok(read !== null && 'unjudged' in read && read.unjudged.state === 'inFlight');
  assert.equal(await s.run(runStatusesWritten(new Map([['aaaa', left]]))), 0);
  assert.equal((await s.run(runStatusesHeld())).size, 0, 'a held status is a judged one');
});

test('statuses observed again are not written, and a process reads the records it compares, once each', async () => {
  const s = stored();
  const observed = manyRecords(5);
  await s.run(runStatusesWritten(observed));
  const keyspace = await s.keyspace();
  const get = vi.spyOn(keyspace, 'get');
  const txn = vi.spyOn(keyspace, 'txn');
  assert.equal(await s.run(runStatusesWritten(observed)), 0);
  assert.equal(get.mock.calls.length, 5);
  assert.equal(txn.mock.calls.length, 0, 'nothing is written');
  get.mockRestore();
  txn.mockRestore();
});

test('a moved status is written and the others are left at their revision', async () => {
  const s = stored();
  await s.run(runStatusesWritten(manyRecords(3)));
  const before = await s.run(runStatusesHeld());
  assert.equal(await s.run(runStatusesWritten(new Map([...manyRecords(3), ['run0', recordOf('finished')]]))), 1);
  const after = await s.run(runStatusesHeld());
  assert.equal(after.get('run1')?.revision, before.get('run1')?.revision, 'the run that did not move is untouched');
  assert.equal(after.get('run0')?.record.status.phase, 'finished');
});

test('records read for some runs are read for those alone', async () => {
  const s = stored();
  await s.run(runStatusesWritten(manyRecords(50)));
  const keyspace = await s.keyspace();
  const get = vi.spyOn(keyspace, 'get');
  const list = vi.spyOn(keyspace, 'list');
  const held = await s.run(runStatusesHeld(['run1', 'run2']));
  assert.deepEqual([...held.keys()].sort(), ['run1', 'run2']);
  assert.equal(get.mock.calls.length, 2);
  assert.equal(list.mock.calls.length, 0);
  get.mockRestore();
  list.mockRestore();
});
