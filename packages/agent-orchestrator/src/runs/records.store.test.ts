/**
 * The Run door's whole list where nothing is kept: callers that overlap at one head of the keyspace share one read of the runs, the asks
 * and the markers, each answers what a lone list answers, and a list that starts after the read ended, or after a write, reads again.
 */
import { expect, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { RunDoor, runDoorKeyspace } from './runs.store.ts';
import { ASKS_PREFIX, RUNMARKS_PREFIX, RUNS_PREFIX } from './run-keys.ts';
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
  const listed = (prefix: string) => list.mock.calls.filter(([p]) => p === prefix).length;
  const all = (n: number) =>
    Effect.runPromise(
      Effect.all(
        Array.from({ length: n }, () => door.runs.list()),
        { concurrency: 'unbounded' },
      ),
    );
  return { door, list, listed, all };
};

test('lists that overlap make one whole read of the runs, the asks and the markers, and each answers what a lone list does', async () => {
  const s = stored();
  const lone = await s.all(1);
  s.list.mockClear();
  const answers = await s.all(4);
  expect(s.listed(RUNS_PREFIX)).toBe(1);
  expect(s.listed(ASKS_PREFIX)).toBe(1);
  expect(s.listed(RUNMARKS_PREFIX)).toBe(1);
  for (const answer of answers) assert.deepEqual(answer, lone[0]);
  assert.deepEqual(
    answers[0]?.map((r) => r.id),
    IDS,
  );
});

test('a list that starts after the shared read ended reads again, so nothing is held between reads', async () => {
  const s = stored();
  await s.all(2);
  s.list.mockClear();
  await s.all(2);
  expect(s.listed(RUNS_PREFIX)).toBe(1);
});

test('a list at a head a write moved is not joined to a read begun before it', async () => {
  const s = stored();
  s.list.mockClear();
  const [, after] = await Effect.runPromise(
    Effect.all([s.door.runs.list(), Effect.andThen(Effect.yieldNow, Effect.andThen(s.door.runs.create(aRun('r-x')), s.door.runs.list()))], {
      concurrency: 'unbounded',
    }),
  );
  assert.equal(after.length, IDS.length + 1);
  expect(s.listed(RUNS_PREFIX)).toBe(2);
});
