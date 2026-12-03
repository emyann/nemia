/**
 * `boundGrantsFor`: the bindings that could hold a request, each with the rules of the role it names, read through the Role door.
 */
import assert from 'node:assert';
import { test } from 'vitest';
import { Effect } from 'effect';
import type { RoleRule } from 'objects';
import { boundGrantsFor } from './grant.verb.ts';
import { RoleDoor } from './role.store.ts';
import { roleDoorMemory } from './memory.store.ts';

const SINCE = '2026-12-03T00:00:00.000Z';
const READ_RUNS: RoleRule = { resources: ['runs'], resourceNames: [], verbs: ['get'] };

/** `program` run over a fresh Role door in memory. */
const on = <A>(program: Effect.Effect<A, unknown, RoleDoor>) => Effect.runPromise(Effect.provide(program, roleDoorMemory()));

test('a RoleBinding that names a ClusterRole carries the ClusterRole’s rules', () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.clusterRoles.write({ namespace: null, name: 'reader', since: SINCE, spec: { rules: [READ_RUNS] } });
      yield* door.bindings.write({
        namespace: 'acme',
        name: 'readers',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'reader' }, subjects: [{ kind: 'Agent', name: 'implement' }] },
      });
      const grants = yield* boundGrantsFor('acme');
      assert.deepEqual(
        grants.map((g) => [g.binding, g.role, g.rules]),
        [[{ kind: 'RoleBinding', name: 'readers', namespace: 'acme' }, { kind: 'ClusterRole', name: 'reader' }, [READ_RUNS]]],
      );
    }),
  ));

test('a binding whose role is gone carries no rules', () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.bindings.write({
        namespace: 'acme',
        name: 'orphan',
        since: SINCE,
        spec: { roleRef: { kind: 'Role', name: 'gone' }, subjects: [{ kind: 'Agent', name: 'implement' }] },
      });
      const grants = yield* boundGrantsFor('acme');
      assert.deepEqual(
        grants.map((g) => g.rules),
        [[]],
      );
    }),
  ));

test('a RoleBinding of another factory is not handed, and none is where the request has no factory', () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.bindings.write({
        namespace: 'other',
        name: 'readers',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Agent', name: 'implement' }] },
      });
      assert.deepEqual(yield* boundGrantsFor('acme'), []);
      assert.deepEqual(yield* boundGrantsFor(null), []);
    }),
  ));

test('the built-in view is reachable by a ClusterRoleBinding, whose scope is every factory', () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.clusterBindings.write({
        namespace: null,
        name: 'everyone-reads',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Agent', name: 'implement' }] },
      });
      const [grant, ...rest] = yield* boundGrantsFor(null);
      assert.equal(rest.length, 0);
      assert.deepEqual(grant?.binding, { kind: 'ClusterRoleBinding', name: 'everyone-reads', namespace: null });
      assert.ok((grant?.rules.length ?? 0) > 0);
    }),
  ));
