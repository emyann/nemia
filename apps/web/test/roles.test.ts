/**
 * What the Roles page reads of the store (src/lib/roles.ts): the join of each binding to the role it names, and the offer a call makes
 * where several roles the person wrote are bound to its caller.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  grantOfferFor,
  grantOfferOf,
  grantsOf,
  placesOf,
  ungrantedOrder,
  type HeldBinding,
  type HeldRole,
  type UngrantedCall,
} from '../src/lib/roles.ts';

const role = (name: string, namespace: string | null) =>
  ({
    kind: namespace === null ? 'ClusterRole' : 'Role',
    name,
    namespace,
    builtin: false,
    rules: [{ resources: ['workflows'], verbs: ['get'], resourceNames: [] }],
  }) satisfies HeldRole;

const binding = (name: string, namespace: string, roleName: string) =>
  ({
    kind: 'RoleBinding',
    name,
    namespace,
    roleRef: { kind: 'Role', name: roleName },
    subjects: [{ kind: 'Agent', name: 'critic' }],
    origin: 'user',
  }) satisfies HeldBinding;

const call = {
  subject: { kind: 'Agent', name: 'critic' },
  factory: 'acme',
  workflow: null,
  step: null,
  verb: 'delete',
  resource: 'runs',
  scope: 'acme',
} satisfies UngrantedCall;

test('a RoleBinding names a Role of its own namespace only: a Role of another factory with the same name is not joined', () => {
  assert.deepEqual(grantsOf([role('r', 'beta')], [binding('b', 'acme', 'r')]), []);
  assert.equal(
    grantsOf([role('r', 'acme'), role('r', 'beta')], [binding('b', 'acme', 'r')])
      .map((g) => g.role.namespace)
      .join(),
    'acme',
  );
});

test('every role the person wrote that is bound to the caller is offered to add the rule to', () => {
  const roles = [role('one', 'acme'), role('two', 'acme')];
  const bindings = [binding('b1', 'acme', 'one'), binding('b2', 'acme', 'two')];
  const offer = grantOfferOf(call, grantsOf(roles, bindings), placesOf(roles, bindings));
  assert.equal(offer.kind, 'add');
  assert.deepEqual(offer.kind === 'add' ? offer.roles.map((r) => r.name) : [], ['one', 'two']);
});

test('a call a binding to the group of every caller covers is read as granted, which the proved offer never sees', () => {
  const discovery = {
    kind: 'ClusterRole',
    name: 'system:discovery',
    namespace: null,
    builtin: true,
    rules: [{ resources: ['health'], verbs: ['get'], resourceNames: [] }],
  } satisfies HeldRole;
  const everyone = {
    kind: 'ClusterRoleBinding',
    name: 'system:discovery',
    namespace: null,
    roleRef: { kind: 'ClusterRole', name: 'system:discovery' },
    subjects: [{ kind: 'Group', name: 'system:authenticated' }],
    origin: 'builtin',
  } satisfies HeldBinding;
  const health = { ...call, verb: 'get', resource: 'health' } satisfies UngrantedCall;
  const grants = grantsOf([discovery], [everyone]);
  const places = placesOf([discovery], [everyone]);
  assert.deepEqual(grantOfferFor(health, grants, places), { kind: 'granted', role: grants[0]?.role });
  assert.equal(grantOfferOf(health, grants, places).kind, 'create');
  assert.equal(grantOfferFor(call, grants, places).kind, 'create');
});

const row = (verb: 'get' | 'list' | 'create', resource: string, count: number) =>
  ({
    subject: { kind: 'Agent', name: 'critic' },
    factory: null,
    workflow: null,
    step: null,
    request: { verb, resource, subresource: null, factory: null, command: null },
    count,
  }) satisfies Parameters<typeof ungrantedOrder>[0];

test('the calls no role granted are drawn most made first, then by the words of the call', () => {
  const rows = [row('list', 'runs', 1), row('get', 'runs', 3), row('create', 'cards', 1)];
  assert.deepEqual(
    rows.sort(ungrantedOrder).map((r) => `${r.request.verb} ${r.request.resource}`),
    ['get runs', 'create cards', 'list runs'],
  );
});
