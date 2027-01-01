/**
 * The uploads' two layers held to their walks (`test/file-walks.ts`): the rooted door, each walk on the keyspace of a fresh scratch
 * store, and the memory stand-in, each on a keyspace in memory of its own with its bytes under a scratch root — what the one says, the
 * other says. And what only a store's root can be asked: a store with no keyspace is read as holding no File, and the read makes none.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { doorFrom, settled, told, unwalked } from '../../test/door-walks.ts';
import { FILE_WALKS, NOW, type FileSide } from '../../test/file-walks.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, storeKeyspace, type Keyspace } from '../keyspace/keyspace.store.ts';
import { uploadsMemory } from './uploads-memory.store.ts';
import { Uploads, type UploadsShape } from './uploads.store.ts';

/** The rooted door at `root`: each method given the store's root, as a program composed at it is. */
function rootedAt(root: string) {
  const door = Effect.runSync(Uploads);
  const given = Object.fromEntries(
    Object.entries(door.uploads).map(([name, method]) => [
      name,
      (...args: never[]) => Effect.provideService((method as (...a: never[]) => Effect.Effect<unknown, unknown>)(...args), StoreRoot, root),
    ]),
  );
  return { uploads: given } as unknown as UploadsShape;
}

/** A side on the rooted keyspace of a fresh store. */
function rootedSide() {
  const root = scratch('wf-file-door-');
  return {
    door: rootedAt(root),
    root,
    layer: 'keyspace',
    keyspace: () => Effect.runPromise(storeKeyspace(root)),
  } satisfies FileSide;
}

/** A side on the memory stand-in, its records in a keyspace in memory of its own. */
async function memorySide() {
  const root = scratch('wf-file-memory-');
  const keyspace: Keyspace = await Effect.runPromise(keyspaceAt(':memory:'));
  return {
    door: doorFrom(Uploads, uploadsMemory(root, keyspace)),
    root,
    layer: 'memory',
    keyspace: async () => keyspace,
  } satisfies FileSide;
}

for (const [layer, sideOf] of [
  ['keyspace', async () => rootedSide()],
  ['memory', memorySide],
] as const) {
  test(`${layer}: every method of the door has a walk`, async () => {
    assert.deepEqual(unwalked((await sideOf()).door, FILE_WALKS), []);
  });
  for (const [method, walks] of Object.entries(FILE_WALKS))
    for (const w of walks)
      test(`${layer}: ${method}: ${w.name}`, async () => {
        const side = await sideOf();
        assert.deepEqual(told(await w.walk(side), side.root), w.says);
      });
}

test('a store with no keyspace and no File record is read as holding no File, and the read makes no file', async () => {
  const root = scratch('wf-file-unmade-');
  const door = rootedAt(root);
  assert.equal(await settled(door.uploads.read('acme', `file_${'0'.repeat(32)}`)), undefined);
  assert.deepEqual(await settled(door.uploads.pruned(NOW)), []);
  assert.deepEqual(fs.readdirSync(root), []);
});
