/**
 * The request attributes (`src/request-attributes.ts`): every endpoint of the `Api` has an entry, no entry is for no endpoint, a route of
 * a kind's plural agrees with its path, and the vocabulary a rule is written in is read off the table.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ACCESS_RESOURCES, Api, MACHINE_RESOURCES, REQUEST_ATTRIBUTES, RESOURCE_PLURALS, RULE_VOCABULARY, attributesUnread } from 'objects';

const plurals = Object.values(RESOURCE_PLURALS);

test('every endpoint of the Api has its request attributes, and a route of a kind reads as its path says', () => {
  assert.deepEqual(attributesUnread(Api, REQUEST_ATTRIBUTES, plurals), []);
});

test('REFUSED: an endpoint left out is named, an entry for none is named, and a wrong verb on a kind route is named', () => {
  const { 'runs.cancel': _left, ...without } = REQUEST_ATTRIBUTES;
  const left = attributesUnread(Api, without, plurals);
  assert.ok(left.length === 1 && left[0]?.startsWith('runs.cancel '));
  assert.equal(attributesUnread(Api, { ...REQUEST_ATTRIBUTES, 'runs.nothing': REQUEST_ATTRIBUTES['runs.list'] }, plurals).length, 1);
  const wrong = attributesUnread(Api, { ...REQUEST_ATTRIBUTES, 'runs.list': { ...REQUEST_ATTRIBUTES['runs.list'], verb: 'get' } }, plurals);
  assert.ok(wrong.length === 1 && wrong[0]?.startsWith('runs.list '));
});

test('the access and machine resources are resources of the table, and the access ones name the four role plurals', () => {
  assert.deepEqual(
    [...ACCESS_RESOURCES, ...MACHINE_RESOURCES].filter(
      (access) => !RULE_VOCABULARY.some((entry) => entry.resource === access || entry.resource.split('/')[0] === access),
    ),
    [],
  );
  for (const plural of [
    RESOURCE_PLURALS.Role,
    RESOURCE_PLURALS.ClusterRole,
    RESOURCE_PLURALS.RoleBinding,
    RESOURCE_PLURALS.ClusterRoleBinding,
  ]) {
    assert.ok(ACCESS_RESOURCES.includes(plural));
  }
  assert.ok(ACCESS_RESOURCES.includes('folders'));
});

test('a resource that lists is watched, and an action is a sub-resource that only creates', () => {
  const runs = RULE_VOCABULARY.find((entry) => entry.resource === 'runs');
  assert.ok(runs?.verbs.includes('list') && runs.verbs.includes('watch'));
  assert.deepEqual(RULE_VOCABULARY.find((entry) => entry.resource === 'runs/retry')?.verbs, ['create']);
});
