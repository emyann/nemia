/**
 * The Role door held to its walks (`test/role-walks.ts`): the rooted door, each walk on the keyspace of a fresh scratch store, and the
 * memory stand-in, each on a keyspace in memory of its own.
 */
import { test } from 'vitest';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { doorFrom, rootedOn, walkedOn } from '../../test/door-walks.ts';
import { ROLE_WALKS } from '../../test/role-walks.ts';
import { RoleDoor } from './role.store.ts';
import { roleDoorMemory } from './memory.store.ts';

for (const [name, body] of walkedOn(ROLE_WALKS, () => {
  const root = scratch('wf-role-door-');
  return { door: rootedOn(Effect.runSync(RoleDoor), root), root, layer: 'keyspace' };
}))
  test(`keyspace: ${name}`, body);

for (const [name, body] of walkedOn(ROLE_WALKS, () => ({ door: doorFrom(RoleDoor, roleDoorMemory()), root: '/memory', layer: 'memory' })))
  test(`memory: ${name}`, body);
