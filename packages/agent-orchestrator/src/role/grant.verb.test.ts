/**
 * `boundGrantsFor`: the bindings that could hold a request, each with the rules of the role it names, read through the Role door; and
 * `tokenGrantsFor`: the roles an agent's standing token holds, each with its rules, beside the bindings of every caller.
 */
import assert from 'node:assert';
import { test } from 'vitest';
import { Effect } from 'effect';
import type { RoleRule } from 'objects';
import { boundGrantsFor, tokenGrantsFor } from './grant.verb.ts';
import { RoleDoor } from './role.store.ts';
import { roleDoorMemory } from './memory.store.ts';

const SINCE = '2026-12-03T00:00:00.000Z';
const READ_RUNS: RoleRule = { resources: ['runs'], resourceNames: [], verbs: ['get'] };

/** The bindings handed for `factory`, but Nemia's built-in ones, which every request is handed (`system:discovery`, `system:nemia`). */
const writtenGrantsFor = (factory: string | null) =>
  Effect.map(boundGrantsFor(factory), (grants) => grants.filter((grant) => !grant.binding.name.startsWith('system:')));

/** `program` run over a fresh Role door in memory. */
const on = <A>(program: Effect.Effect<A, unknown>) => Effect.runPromise(Effect.provide(program, roleDoorMemory()));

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
      const grants = yield* writtenGrantsFor('acme');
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
      const grants = yield* writtenGrantsFor('acme');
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
      assert.deepEqual(yield* writtenGrantsFor('acme'), []);
      assert.deepEqual(yield* writtenGrantsFor(null), []);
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
      const [grant, ...rest] = yield* writtenGrantsFor(null);
      assert.equal(rest.length, 0);
      assert.deepEqual(grant?.binding, { kind: 'ClusterRoleBinding', name: 'everyone-reads', namespace: null });
      assert.ok((grant?.rules.length ?? 0) > 0);
    }),
  ));

test('every request is handed the built-in binding that grants discovery and health to the group of every caller', () =>
  on(
    Effect.gen(function* () {
      for (const factory of [null, 'acme']) {
        const builtin = (yield* boundGrantsFor(factory)).filter((grant) => grant.binding.name === 'system:discovery');
        assert.equal(builtin.length, 1);
        assert.deepEqual(builtin[0]?.subjects, [{ kind: 'Group', name: 'system:authenticated' }]);
        assert.deepEqual(builtin[0]?.rules, [{ resources: ['discovery', 'health'], resourceNames: [], verbs: ['get'] }]);
        assert.equal(builtin[0]?.binding.namespace, null);
      }
    }),
  ));

test("a token's grants are the rules of the roles it holds, a Role of its factory and a ClusterRole, and the bindings of every caller", () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.roles.write({ namespace: 'acme', name: 'reader', since: SINCE, spec: { rules: [READ_RUNS] } });
      const token = {
        name: 'ops',
        agent: 'implement',
        factory: 'acme',
        roles: [
          { kind: 'ClusterRole', name: 'view' },
          { kind: 'Role', name: 'reader' },
          { kind: 'Role', name: 'gone' },
        ],
      } as const;
      const grants = yield* tokenGrantsFor('acme', token);
      const own = grants.filter((grant) => grant.binding.kind === 'Token');
      assert.deepEqual(
        own.map((grant) => [grant.binding, grant.role.name, grant.subjects, grant.rules.length > 0]),
        ['view', 'reader', 'gone'].map((role) => [
          { kind: 'Token', name: 'ops', namespace: 'acme' },
          role,
          [{ kind: 'Agent', name: 'implement' }],
          role !== 'gone',
        ]),
      );
      assert.deepEqual(
        grants.filter((grant) => grant.binding.kind !== 'Token').map((grant) => grant.binding.name),
        ['system:discovery'],
      );
    }),
  ));

test('a RoleBinding that names the token’s agent is not among the token’s grants', () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.bindings.write({
        namespace: 'acme',
        name: 'agent-reads',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Agent', name: 'implement' }] },
      });
      const grants = yield* tokenGrantsFor('acme', { name: 'ops', agent: 'implement', factory: null, roles: [] });
      assert.deepEqual(
        grants.map((grant) => grant.binding.name),
        ['system:discovery'],
      );
    }),
  ));

test('every request is handed the built-in binding of edit to the agent nemia, whose chat the person answers', () =>
  on(
    Effect.gen(function* () {
      for (const factory of [null, 'acme']) {
        const builtin = (yield* boundGrantsFor(factory)).filter((grant) => grant.binding.name === 'system:nemia');
        assert.equal(builtin.length, 1);
        assert.deepEqual(builtin[0]?.subjects, [{ kind: 'Agent', name: 'nemia' }]);
        assert.deepEqual(builtin[0]?.role, { kind: 'ClusterRole', name: 'edit' });
        assert.ok((builtin[0]?.rules.length ?? 0) > 0);
      }
    }),
  ));
