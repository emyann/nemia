/**
 * A run's markers as records of the keyspace: a guarded write is one transaction; a marker moves its run's stamp alone; a run's id is
 * taken by any marker of it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { RunDoor, runDoorKeyspace } from './runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { stepTaskId } from '../record/record.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { taskEntriesInserted } from '../task-events/task-events.store.ts';
import { act, doorFrom } from '../../test/door-walks.ts';
import { aRun } from '../../test/run-walks.ts';
import { markerKeys, plantForgetting, runKey } from '../../testing.ts';

const idOf = (id: string) => RunId.read(id) satisfies RunId;

/** A store of its own with the run `id` made through the door. */
const stored = (id: string) => {
  const root = scratch('wf-marks-');
  const door = doorFrom(RunDoor, runDoorKeyspace(root));
  act(door.runs.create(aRun(id)));
  return { root, door };
};

describe('a guarded write is one transaction', () => {
  test('two cancels at once keep the first time, two holds put at once leave one, and two words said take 1 and 2', () => {
    const { root, door } = stored('m-race');
    const holds = act(
      Effect.all([door.holds.put(idOf('m-race'), ['x'], {}), door.holds.put(idOf('m-race'), ['y'], {})], { concurrency: 'unbounded' }),
    ) as unknown[];
    assert.equal(holds.filter((h) => h !== null).length, 1);
    act(
      Effect.all([door.said.put(idOf('m-race'), 'implement', 'one'), door.said.put(idOf('m-race'), 'implement', 'two')], {
        concurrency: 'unbounded',
      }),
    );
    const [a, b] = act(Effect.all([door.runs.cancel(idOf('m-race')), door.runs.cancel(idOf('m-race'))], { concurrency: 'unbounded' })) as [
      string,
      string,
    ];
    assert.equal(a, b);
    assert.deepEqual(markerKeys(root, 'm-race'), ['cancelled', 'hold', 'said/1', 'said/2']);
  });
  test("REFUSED: words for a step whose first try is filed are not kept, and another step's are", () => {
    const { root, door } = stored('m-filed');
    act(
      Effect.flatMap(keyspaceAt(keyspaceFile(root)), (ks) => taskEntriesInserted(ks, stepTaskId({ id: 'm-filed' }, 'implement'), ['{}'])),
    );
    assert.equal(act(door.said.put(idOf('m-filed'), 'implement', 'too late')), null);
    assert.ok(act(door.said.put(idOf('m-filed'), 'review', 'in time')));
    assert.deepEqual(markerKeys(root, 'm-filed'), ['said/1']);
  });
  test('two releases at once keep the first: the second is answered null, and one marker stands', () => {
    const { root, door } = stored('m-free');
    const both = act(
      Effect.all([door.released.put(idOf('m-free')), door.released.put(idOf('m-free'), { kind: 'user', user: 'owner', token: 'laptop' })], {
        concurrency: 'unbounded',
      }),
    ) as unknown[];
    assert.equal(both.filter((r) => r !== null).length, 1);
    assert.deepEqual(markerKeys(root, 'm-free'), ['released']);
  });
  test('a hold lifted by a person writes who, and the hold is gone', () => {
    const { root, door } = stored('m-lift');
    const hold = act(door.holds.put(idOf('m-lift'), [], {})) as { at: string };
    assert.ok(act(door.holds.lift(idOf('m-lift'), hold.at, { kind: 'user', user: 'owner', token: 'laptop' })));
    assert.deepEqual(markerKeys(root, 'm-lift'), ['lifted', 'unheld']);
  });
});

describe("a run's stamp and the ids it takes", () => {
  test("a marker written for a run moves that run's stamp and no other's, and removed moves it again", () => {
    const { door } = stored('m-stamp-a');
    act(door.runs.create(aRun('m-stamp-b')));
    const stamps = () => act(door.runs.stamps()) as Map<string, string>;
    const before = stamps();
    act(door.labels.put(idOf('m-stamp-a'), { team: 'core' }));
    const written = stamps();
    assert.notEqual(written.get('m-stamp-a'), before.get('m-stamp-a'));
    assert.equal(written.get('m-stamp-b'), before.get('m-stamp-b'));
    act(door.labels.put(idOf('m-stamp-a'), {}));
    assert.notEqual(stamps().get('m-stamp-a'), written.get('m-stamp-a'));
  });
  test('a new run is refused an id only a forgetting marker or only a directory holds', () => {
    const root = scratch('wf-marks-taken-');
    const door = doorFrom(RunDoor, runDoorKeyspace(root));
    plantForgetting(root, 't-forgetting', JSON.stringify({ run: 't-forgetting', taskIds: [] }));
    fs.mkdirSync(path.join(root, 'runs', 't-dir'), { recursive: true });
    for (const id of ['t-forgetting', 't-dir']) assert.equal(act(door.runs.taken(idOf(id))), true, id);
    assert.equal(act(door.runs.taken(idOf('t-free'))), false);
    assert.equal(runKey('t-free').endsWith('t-free'), true);
  });
});
