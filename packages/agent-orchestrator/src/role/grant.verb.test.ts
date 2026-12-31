/**
 * `boundGrantsFor`: the bindings that could hold a request, each with the rules of the role it names, read through the Role door; and
 * `grantAnswered`: whether a caller's bindings grant a request, the built-in ones judged first with no read of the store.
 */
import assert from 'node:assert';
import { test } from 'vitest';
import { Effect, Layer } from 'effect';
import { TestClock } from 'effect/testing';
import { OWNER_USER, REQUEST_ATTRIBUTES, type RoleRule, type RoleSubject } from 'objects';
import type { BoundGrant } from '../../contracts/role-grant.contract.ts';
import { factoryDoorMemory } from '../factory/door/memory.store.ts';
import { gateHoldersOf } from './gate-role.ts';
import { boundGrantsEverywhere, boundGrantsFor, builtinGrants, grantAnswered } from './grant.verb.ts';
import { RoleDoor } from './role.store.ts';
import { roleDoorMemory } from './memory.store.ts';

const SINCE = '2026-12-03T00:00:00.000Z';
const READ_RUNS: RoleRule = { resources: ['runs'], resourceNames: [], verbs: ['get'] };

/** The bindings handed for `factory`, but the built-in ones, which every request is handed (`system:discovery`). */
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

const user = (name: string, expiresAt?: string) => ({ kind: 'User' as const, name, ...(expiresAt === undefined ? {} : { expiresAt }) });

test('a hold that has ended leaves the grants from the instant of its end, and the others of its binding stay', () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      const end = Date.parse('2026-12-31T18:00:00.000Z');
      const subjects = [user('kim', '2026-12-31T18:00:00.000Z'), user('sam'), user('lee', '2026-12-31T20:00:00+01:00')];
      yield* door.bindings.write({
        namespace: 'acme',
        name: 'readers',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects },
      });
      const everywhere = Effect.map(boundGrantsEverywhere, (all) => all.filter((grant) => grant.binding.name === 'readers'));
      const namesOf = (all: readonly BoundGrant[]) => all.flatMap((grant) => grant.subjects.map((subject) => subject.name));
      yield* TestClock.setTime(end - 1);
      assert.deepEqual(namesOf(yield* writtenGrantsFor('acme')), ['kim', 'sam', 'lee']);
      yield* TestClock.setTime(end);
      assert.deepEqual(namesOf(yield* writtenGrantsFor('acme')), ['sam', 'lee']);
      assert.deepEqual(namesOf(yield* everywhere), ['sam', 'lee']);
    }).pipe(Effect.provide(Layer.merge(TestClock.layer(), factoryDoorMemory()))),
  ));

test('a holder two bindings name is said once, by the hold that lasts longest', () => {
  const rules: RoleRule[] = [{ resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] }];
  const grant = (name: string, subjects: RoleSubject[]) =>
    ({
      binding: { kind: 'RoleBinding', name, namespace: 'acme' },
      role: { kind: 'Role', name: 'signer' },
      rules,
      subjects,
    }) satisfies BoundGrant;
  const [noon, six] = ['2026-12-31T12:00:00Z', '2026-12-31T18:00:00Z'];
  const bound = [
    grant('a', [user('kim', noon), user('sam', six)]),
    grant('b', [user('kim', six), user('sam')]),
    grant('c', [user('sam', noon)]),
  ];
  assert.deepEqual(gateHoldersOf('signer', 'acme', bound), [user('kim', six), user('sam')]);
});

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
        assert.deepEqual(builtin[0]?.rules, [
          { resources: ['discovery', 'health'], resourceNames: [], verbs: ['get'] },
          { resources: ['selfsubjectreview'], resourceNames: [], verbs: ['get'] },
          { resources: ['selfsubjectaccessreviews'], resourceNames: [], verbs: ['create'] },
          { resources: ['view-catalog'], resourceNames: [], verbs: ['get'] },
        ]);
        assert.equal(builtin[0]?.binding.namespace, null);
      }
    }),
  ));

test('the owner is granted every request by the built-in system:owner binding, though the Role door fails every read', () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const failing = Layer.succeed(RoleDoor)(
        new Proxy({} as never, {
          get: () => {
            throw new Error('the store was read');
          },
        }),
      );
      for (const [key, attributes] of Object.entries(REQUEST_ATTRIBUTES)) {
        const request = { ...attributes, ...attributes.judgedAs, factory: 'acme' } as never;
        const answered = yield* Effect.provide(grantAnswered(request, { kind: 'user', name: OWNER_USER }), failing);
        assert.equal(answered.decision, 'granted', key);
      }
    }),
  ));

test('a user other than the owner is granted only what a binding that names it gives', () =>
  on(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      yield* door.clusterRoles.write({ namespace: null, name: 'reader', since: SINCE, spec: { rules: [READ_RUNS] } });
      const request = { resource: 'runs', subresource: null, verb: 'get', factory: 'acme', name: null, run: null } as never;
      const operator = { kind: 'user', name: 'operator' } as const;
      assert.equal((yield* grantAnswered(request, operator)).decision, 'ungranted');
      yield* door.clusterBindings.write({
        namespace: null,
        name: 'operator-reads',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'reader' }, subjects: [{ kind: 'User', name: 'operator' }] },
      });
      assert.equal((yield* grantAnswered(request, operator)).decision, 'granted');
      assert.equal((yield* grantAnswered(request, { kind: 'user', name: 'other' })).decision, 'ungranted');
    }),
  ));

test('the built-in bindings include system:owner, which binds admin to the user owner', () =>
  assert.deepEqual(
    builtinGrants()
      .filter((grant) => grant.binding.name === 'system:owner')
      .map((grant) => [grant.role.name, grant.subjects]),
    [['admin', [{ kind: 'User', name: OWNER_USER }]]],
  ));

test('the built-in system:stats-review binding gives the agent argus the ClusterRole view in the factory asked about, and in no other', () =>
  on(
    Effect.gen(function* () {
      const bound = (factory: string | null) =>
        boundGrantsFor(factory).pipe(Effect.map((grants) => grants.filter((grant) => grant.binding.name === 'system:stats-review')));
      const [acme] = yield* bound('acme');
      assert.deepEqual(acme?.binding, { kind: 'RoleBinding', name: 'system:stats-review', namespace: 'acme' });
      assert.deepEqual(acme?.subjects, [{ kind: 'Agent', name: 'argus' }]);
      assert.deepEqual(acme?.role, { kind: 'ClusterRole', name: 'view' });
      assert.ok((acme?.rules.length ?? 0) > 0);
      assert.equal((yield* bound('acme')).length, 1);
      assert.deepEqual(yield* bound(null), [], 'a request with no factory is handed none');
    }),
  ));

test('themis reads her own factory by the built-in system:instructions-review binding, and files, approves and writes nothing', () =>
  on(
    Effect.gen(function* () {
      const themis = {
        kind: 'subject',
        holds: 'agent',
        name: 'themis',
        factory: 'acme',
        run: 'run-1',
        step: 'review',
        workflow: 'instructions-review',
      } as const;
      const decided = (verb: string, resource: string, factory: string, subresource: string | null = null) =>
        Effect.map(
          grantAnswered({ resource, subresource, verb, factory, name: null, run: null } as never, themis),
          (answer) => answer.decision,
        );
      for (const resource of ['workflows', 'agents', 'skills', 'factories', 'proposals'])
        assert.equal(yield* decided('get', resource, 'acme'), 'granted', resource);
      assert.equal(yield* decided('create', 'proposals', 'acme'), 'ungranted');
      assert.equal(yield* decided('create', 'proposals', 'acme', 'approve'), 'ungranted');
      assert.equal(yield* decided('update', 'workflows', 'acme'), 'ungranted');
      assert.equal(yield* decided('create', 'proposals', 'beta'), 'ungranted');
    }),
  ));

test('argus reads the stats, runs and cards of his own factory by that binding, writes nothing, and reads no other factory', () =>
  on(
    Effect.gen(function* () {
      const argus = {
        kind: 'subject',
        holds: 'agent',
        name: 'argus',
        factory: 'acme',
        run: 'run-1',
        step: 'argus',
        workflow: 'stats-review',
      } as const;
      const request = (verb: string, resource: string, factory: string) =>
        ({ resource, subresource: null, verb, factory, name: null, run: null }) as never;
      for (const resource of ['stats', 'cards', 'runs', 'factories'])
        assert.equal((yield* grantAnswered(request('get', resource, 'acme'), argus)).decision, 'granted', resource);
      assert.equal((yield* grantAnswered(request('delete', 'cards', 'acme'), argus)).decision, 'ungranted');
      assert.equal((yield* grantAnswered(request('create', 'cards', 'acme'), argus)).decision, 'ungranted');
      assert.equal((yield* grantAnswered(request('get', 'stats', 'beta'), argus)).decision, 'ungranted');
      assert.equal((yield* grantAnswered(request('get', 'stats', 'acme'), { ...argus, name: 'implementer' })).decision, 'ungranted');
    }),
  ));
