/**
 * The Run door's stand-in over a keyspace in memory, held to the door's walks (`test/run-walks.ts`), each on a stand-in of its own: what
 * the file's keyspace says (`test/run-store.test.ts` runs the same walks on it), the stand-in says.
 */
import { test } from 'vitest';
import { scratch } from 'test-kit/scratch';
import { runDoorMemory } from './memory.store.ts';
import { RunDoor } from './runs.store.ts';
import { doorFrom, walksOn } from '../../test/door-walks.ts';
import { RUN_WALKS } from '../../test/run-walks.ts';

for (const [name, body] of walksOn(RUN_WALKS, () => {
  const root = scratch('wf-run-memory-');
  return { door: doorFrom(RunDoor, runDoorMemory(root)), root, layer: 'memory' };
}))
  test(name, body);
