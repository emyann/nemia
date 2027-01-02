/**
 * The built-in ClusterRoles (`src/role/builtin.ts`) are `builtinGrants` answered over objects' rule vocabulary: each role's rules cover
 * exactly the pairs of a resource and a verb the vocabulary holds that the function grants it, and nothing else. The roles of Nemia's own
 * (`SYSTEM_ROLE_NAMES`) grant what is written here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ACCESS_RESOURCES, ANSWER_RESOURCES, GATE_RESOURCES, MACHINE_RESOURCES, RULE_VOCABULARY } from 'objects';
import {
  BUILTIN_ROLE_NAMES,
  DISCOVERY_NAME,
  KEPT_ROLE_NAMES,
  SYSTEM_ROLE_NAMES,
  builtinClusterRoles,
  builtinGrants,
  builtinRoleBindings,
} from '../src/role/builtin.ts';

const pairsOf = (rules: readonly { readonly resources: readonly string[]; readonly verbs: readonly string[] }[]) =>
  rules.flatMap((rule) => rule.resources.flatMap((resource) => rule.verbs.map((verb) => `${resource} ${verb}`))).sort();

test('each built-in role grants exactly the pairs of the vocabulary builtinGrants answers true for it', () => {
  const roles = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  assert.deepEqual(
    roles.map((role) => role.metadata.name),
    [...BUILTIN_ROLE_NAMES, ...SYSTEM_ROLE_NAMES],
  );
  for (const role of roles.filter((one) => !SYSTEM_ROLE_NAMES.includes(one.metadata.name))) {
    const expected = RULE_VOCABULARY.flatMap((entry) =>
      entry.verbs
        .filter((verb) =>
          builtinGrants(
            role.metadata.name as 'view',
            entry.resource,
            verb,
            ACCESS_RESOURCES,
            ANSWER_RESOURCES,
            MACHINE_RESOURCES,
            GATE_RESOURCES,
          ),
        )
        .map((verb) => `${entry.resource} ${verb}`),
    ).sort();
    assert.deepEqual(pairsOf(role.spec.rules), expected, role.metadata.name);
    assert.equal(role.status.origin, 'builtin');
  }
});

test('each role for an act admin does not give answers the gate of its own name, and nothing else', () => {
  const roles = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  for (const name of KEPT_ROLE_NAMES)
    assert.deepEqual(
      roles.find((one) => one.metadata.name === name)?.spec.rules,
      [{ resources: ['gates/answer'], resourceNames: [name], verbs: ['create'] }],
      name,
    );
});

test('the discovery role grants a get of discovery, of health and of who one is, the ask of what one may do, the view catalog, and nothing else', () => {
  const role = builtinClusterRoles('2026-01-01T00:00:00.000Z').find((one) => one.metadata.name === DISCOVERY_NAME);
  assert.deepEqual(pairsOf(role?.spec.rules ?? []), [
    'discovery get',
    'health get',
    'selfsubjectaccessreviews create',
    'selfsubjectreview get',
    'view-catalog get',
  ]);
  assert.equal(role?.status.origin, 'builtin');
});

test('the instructions reviewer is bound to view in each factory, and no ClusterRole of its own files a proposal', () => {
  const roles = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  assert.ok(!roles.some((one) => one.metadata.name === 'system:instructions-review'));
  const binding = builtinRoleBindings('acme', '2026-01-01T00:00:00.000Z').find((one) => one.metadata.name === 'system:instructions-review');
  assert.deepEqual(binding?.spec, { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Agent', name: 'themis' }] });
});

test('only admin reaches the roles and bindings', () => {
  const [view, edit, admin] = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  const reaches = (role: typeof view) => role?.spec.rules.some((rule) => rule.resources.some((resource) => resource.startsWith('roles')));
  assert.deepEqual([reaches(view), reaches(edit), reaches(admin)], [false, false, true]);
});

test("the daemon's log, which shows every factory's work, is read by admin alone, while view and edit still read the daemon", () => {
  const [view, edit, admin] = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  const reads = (role: typeof view) => ['daemon get', 'daemon/log get'].filter((pair) => pairsOf(role?.spec.rules ?? []).includes(pair));
  assert.deepEqual([reads(view), reads(edit), reads(admin)], [['daemon get'], ['daemon get'], ['daemon get', 'daemon/log get']]);
});

test('edit writes no machine resource and view lists no folder, while both still read the machine', () => {
  const [view, edit] = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  const pairs = (role: typeof view) => pairsOf(role?.spec.rules ?? []);
  for (const pair of [
    'catalogs create',
    'catalogs update',
    'catalogs delete',
    'readiness/fixes create',
    'readiness/turns create',
    'upgrades create',
  ]) {
    assert.ok(!pairs(edit).includes(pair), pair);
  }
  for (const pair of ['catalogs list', 'readiness get']) {
    assert.ok(pairs(view).includes(pair) && pairs(edit).includes(pair), pair);
  }
  assert.ok(!pairs(view).includes('folders list') && !pairs(edit).includes('folders list'));
});
