/**
 * The Run door's stamps off an index a process keeps (`StampIndex`): a second read with nothing written reads no record's revision, a write
 * moves its run's stamp alone, whatever the index holds equals a whole read, and a keyspace compacted past the index's head, or a call that
 * overlaps another across a write, still answers what a whole read answers.
 */
import { expect, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { scratch } from 'test-kit/scratch';
import { RunDoor, runDoorKeyspace } from './runs.store.ts';
import { asksPrefix } from './run-keys.ts';
import { stampIndexLayer } from './stamps.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { RunId } from '../record/record.model.ts';
import { act, doorFrom } from '../../test/door-walks.ts';
import { aRun } from '../../test/run-walks.ts';

const idOf = (id: string) => RunId.read(id) satisfies RunId;
const IDS = ['s-a', 's-b', 's-c', 's-d'];

/** A store of its own with the runs made through the door: reads that keep an index and reads that go whole, and its keyspace to watch. */
const stored = () => {
  const root = scratch('wf-stamps-');
  const door = doorFrom(RunDoor, runDoorKeyspace(root));
  for (const id of IDS) act(door.runs.create(aRun(id)));
  const keyspace = Effect.runSync(keyspaceAt(keyspaceFile(root)));
  const index = Effect.runSync(Effect.scoped(Layer.build(stampIndexLayer())));
  const kept = () => Effect.provideContext(door.runs.stamps(), index);
  const whole = () => act(door.runs.stamps()) as Map<string, string>;
  return { door, keyspace, kept: () => Effect.runPromise(kept()), keptEffect: kept, whole };
};

test('a second read with nothing written reads no revisions and answers the same stamps', async () => {
  const s = stored();
  const first = await s.kept();
  assert.deepEqual(first, s.whole());
  const revisions = vi.spyOn(s.keyspace, 'revisions');
  const second = await s.kept();
  expect(revisions).not.toHaveBeenCalled();
  assert.deepEqual(second, first);
});

test("a write of a run's marker or record moves that run's stamp alone, and a removed marker drops its part", async () => {
  const s = stored();
  const before = await s.kept();
  act(s.door.labels.put(idOf('s-a'), { team: 'core' }));
  const labelled = await s.kept();
  assert.notEqual(labelled.get('s-a'), before.get('s-a'));
  for (const id of ['s-b', 's-c', 's-d']) assert.equal(labelled.get(id), before.get(id));
  assert.deepEqual(labelled, s.whole());
  act(s.door.labels.put(idOf('s-a'), {}));
  const cleared = await s.kept();
  assert.deepEqual(cleared, s.whole());
  assert.notEqual(cleared.get('s-a'), labelled.get('s-a'));
});

test('after a sequence of writes the stamps equal a whole read', async () => {
  const s = stored();
  await s.kept();
  const steps: ((id: string) => void)[] = [
    (id) => act(s.door.labels.put(idOf(id), { n: id })),
    (id) => act(s.door.holds.put(idOf(id), ['x'], {})),
    (id) => act(s.door.runs.cancel(idOf(id))),
    (id) => act(s.door.labels.put(idOf(id), {})),
    () => Effect.runSync(s.keyspace.write(`${asksPrefix('s-d')}retry-1`, { verb: 'create', expected: null, value: '{}' })),
    () =>
      Effect.runSync(
        Effect.flatMap(s.keyspace.get(`${asksPrefix('s-d')}retry-1`), (held) =>
          s.keyspace.write(`${asksPrefix('s-d')}retry-1`, { verb: 'delete', expected: held?.revision ?? null, value: '' }),
        ),
      ),
  ];
  for (const [i, step] of steps.entries()) {
    step(IDS[i % IDS.length] ?? 's-a');
    assert.deepEqual(await s.kept(), s.whole());
  }
  act(s.door.runs.create(aRun('s-new')));
  assert.deepEqual(await s.kept(), s.whole());
});

test('a keyspace compacted past the index head is read whole', async () => {
  const s = stored();
  await s.kept();
  act(s.door.labels.put(idOf('s-b'), { team: 'core' }));
  Effect.runSync(s.keyspace.compact(0, 1000));
  Effect.runSync(s.keyspace.compact(0, 2000));
  assert.deepEqual(await s.kept(), s.whole());
});

test('two calls that overlap across a write answer what a whole read does', async () => {
  const s = stored();
  await s.kept();
  const [, , after] = await Effect.runPromise(
    Effect.all(
      [
        s.keptEffect(),
        Effect.andThen(
          Effect.yieldNow,
          Effect.sync(() => act(s.door.labels.put(idOf('s-c'), { team: 'x' }))),
        ),
        Effect.andThen(Effect.yieldNow, s.keptEffect()),
      ],
      {
        concurrency: 'unbounded',
      },
    ),
  );
  assert.deepEqual(await s.kept(), s.whole());
  assert.equal(after.size, IDS.length);
});
