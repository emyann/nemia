/**
 * The Run door's whole list, read from the run's tables: callers that overlap each answer what a lone list answers, from the rows and not
 * from the keyspace's keys, and a list after a write answers it.
 */
import { expect, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { RunDoor, runDoorKeyspace } from './runs.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { doorFrom, done } from '../../test/door-walks.ts';
import { aRun } from '../../test/run-walks.ts';

/** The runs a store holds: enough that a read of them all outlasts the other callers' way to it.*/
const IDS = Array.from({ length: 600 }, (_, i) => `r-${String(i).padStart(3, '0')}`);

/** A store of its own with the runs made through the door, and a watch on its keyspace's list. */
const stored = () => {
  const root = scratch('wf-records-');
  const door = doorFrom(RunDoor, runDoorKeyspace(root));
  for (const id of IDS) done(door.runs.create(aRun(id)));
  const keyspace = Effect.runSync(keyspaceAt(keyspaceFile(root)));
  const list = vi.spyOn(keyspace, 'list');
  const all = (n: number) =>
    Effect.runPromise(
      Effect.all(
        Array.from({ length: n }, () => door.runs.list()),
        { concurrency: 'unbounded' },
      ),
    );
  return { door, list, all };
};

test('lists that overlap each answer what a lone list does, in the order of the ids, and read no key of the keyspace', async () => {
  const s = stored();
  const lone = await s.all(1);
  s.list.mockClear();
  const answers = await s.all(4);
  expect(s.list).not.toHaveBeenCalled();
  for (const answer of answers) assert.deepEqual(answer, lone[0]);
  assert.deepEqual(
    answers[0]?.map((r) => r.id),
    IDS,
  );
});

test('a list after a write answers it, whatever list was under way', async () => {
  const s = stored();
  const [, after] = await Effect.runPromise(
    Effect.all([s.door.runs.list(), Effect.andThen(Effect.yieldNow, Effect.andThen(s.door.runs.create(aRun('r-x')), s.door.runs.list()))], {
      concurrency: 'unbounded',
    }),
  );
  assert.equal(after.length, IDS.length + 1);
});
