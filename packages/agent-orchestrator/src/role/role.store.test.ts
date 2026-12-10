/**
 * The Role door held to its walks (`test/role-walks.ts`): the rooted door, each walk on the keyspace of a fresh scratch store, and the
 * memory stand-in, each on a keyspace in memory of its own.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, PubSub } from 'effect';
import { scratch } from 'test-kit/scratch';
import { doorFrom, rootedOn, walkedOn } from '../../test/door-walks.ts';
import { ROLE_WALKS } from '../../test/role-walks.ts';
import { StoreRoot } from '../config/root.store.ts';
import { StoreWrites, storeWritesLayer } from '../pace/pace.store.ts';
import { BINDINGS_PREFIXES, RoleDoor } from './role.store.ts';
import { roleDoorMemory } from './memory.store.ts';

for (const [name, body] of walkedOn(ROLE_WALKS, () => {
  const root = scratch('wf-role-door-');
  return { door: rootedOn(Effect.runSync(RoleDoor), root), root, layer: 'keyspace' };
}))
  test(`keyspace: ${name}`, body);

for (const [name, body] of walkedOn(ROLE_WALKS, () => ({ door: doorFrom(RoleDoor, roleDoorMemory()), root: '/memory', layer: 'memory' })))
  test(`memory: ${name}`, body);

test('a binding written through the door is announced under one of the prefixes that wake the keeper, a role under none', async () => {
  const root = scratch('wf-role-announced-');
  const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'ada' }] } as never;
  const announced = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const hub = yield* StoreWrites;
        assert.ok(hub, 'a hub is provided');
        const sub = yield* PubSub.subscribe(hub);
        const door = yield* RoleDoor;
        yield* door.bindings.write({ namespace: 'acme', name: 'one', since: 'then', spec });
        yield* door.clusterBindings.write({ namespace: null, name: 'two', since: 'then', spec });
        yield* door.clusterRoles.write({ namespace: null, name: 'role', since: 'then', spec: { rules: [] } });
        return yield* PubSub.takeBetween(sub, 0, 100);
      }).pipe(Effect.provide(storeWritesLayer()), Effect.provideService(StoreRoot, root)),
    ),
  );
  const woken = announced.filter((key) => BINDINGS_PREFIXES.some((prefix) => key.startsWith(prefix)));
  assert.equal(woken.length, 2);
  assert.equal(announced.length, 3);
});
