/**
 * The built-in ClusterRoles (`src/role/builtin.ts`) are `builtinGrants` answered over objects' rule vocabulary: each role's rules cover
 * exactly the pairs of a resource and a verb the vocabulary holds that the function grants it, and nothing else.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ACCESS_RESOURCES, ANSWER_RESOURCES, RULE_VOCABULARY } from 'objects';
import { BUILTIN_ROLE_NAMES, DISCOVERY_NAME, builtinClusterRoles, builtinGrants } from '../src/role/builtin.ts';

const pairsOf = (rules: readonly { readonly resources: readonly string[]; readonly verbs: readonly string[] }[]) =>
  rules.flatMap((rule) => rule.resources.flatMap((resource) => rule.verbs.map((verb) => `${resource} ${verb}`))).sort();

test('each built-in role grants exactly the pairs of the vocabulary builtinGrants answers true for it', () => {
  const roles = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  assert.deepEqual(
    roles.map((role) => role.metadata.name),
    [...BUILTIN_ROLE_NAMES, DISCOVERY_NAME],
  );
  for (const role of roles.filter((one) => one.metadata.name !== DISCOVERY_NAME)) {
    const expected = RULE_VOCABULARY.flatMap((entry) =>
      entry.verbs
        .filter((verb) => builtinGrants(role.metadata.name as 'view', entry.resource, verb, ACCESS_RESOURCES, ANSWER_RESOURCES))
        .map((verb) => `${entry.resource} ${verb}`),
    ).sort();
    assert.deepEqual(pairsOf(role.spec.rules), expected, role.metadata.name);
    assert.equal(role.status.origin, 'builtin');
  }
});

test('the discovery role grants a get of discovery, of health and of the review of oneself, and nothing else', () => {
  const role = builtinClusterRoles('2026-01-01T00:00:00.000Z').find((one) => one.metadata.name === DISCOVERY_NAME);
  assert.deepEqual(pairsOf(role?.spec.rules ?? []), ['discovery get', 'health get', 'selfsubjectreview get']);
  assert.equal(role?.status.origin, 'builtin');
});

test('only admin reaches the roles and bindings', () => {
  const [view, edit, admin] = builtinClusterRoles('2026-01-01T00:00:00.000Z');
  const reaches = (role: typeof view) => role?.spec.rules.some((rule) => rule.resources.some((resource) => resource.startsWith('roles')));
  assert.deepEqual([reaches(view), reaches(edit), reaches(admin)], [false, false, true]);
});
