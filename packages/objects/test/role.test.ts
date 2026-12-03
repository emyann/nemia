/**
 * A role's rule is refused at decode when it names what the api does not serve (`src/role.ts`): a resource outside the vocabulary, a verb
 * none of its resources take, `ownRun` off a run; and a binding's subject and role reference are closed words.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { ClusterRoleBindingSpec, RoleBindingSpec, RoleRule, RoleSpec } from 'objects';

const decodes = (schema: Schema.Decoder<unknown>, value: unknown) => Schema.decodeUnknownExit(schema)(value)._tag === 'Success';

const rule = (resources: string[], verbs: string[], extra: object = {}) => ({ resources, resourceNames: [], verbs, ...extra });

describe('a rule', () => {
  test('naming a resource, a sub-resource and the reads of one is accepted', () => {
    assert.ok(decodes(RoleRule, rule(['runs/retry'], ['create'])));
    assert.ok(decodes(RoleRule, rule(['runs'], ['get'], { ownRun: true })));
    assert.ok(decodes(RoleRule, rule(['runs'], ['get', 'list', 'watch'])));
    assert.ok(decodes(RoleSpec, { rules: [rule(['runs'], ['get'])] }));
  });

  test('REFUSED: a resource the api does not serve', () => {
    assert.ok(!decodes(RoleRule, rule(['runs/frobnicate'], ['create'])));
    assert.ok(!decodes(RoleRule, rule(['*'], ['get'])));
  });

  test('REFUSED: a verb of no kind', () => {
    assert.ok(!decodes(RoleRule, rule(['runs'], ['escalate'])));
  });

  test('REFUSED: a verb none of its resources take', () => {
    assert.ok(!decodes(RoleRule, rule(['runs/retry'], ['get'])));
  });

  test('REFUSED: ownRun on a resource that is no run', () => {
    assert.ok(!decodes(RoleRule, rule(['cards'], ['get'], { ownRun: true })));
  });
});

describe('a binding', () => {
  const roleRef = { kind: 'ClusterRole', name: 'view' };
  test('names a role and subjects of an agent, a step or a program', () => {
    const subjects = [
      { kind: 'Agent', name: 'grace' },
      { kind: 'Step', workflow: 'build', name: 'implement', namespace: 'nemia' },
      { kind: 'Program', name: 'land' },
    ];
    assert.ok(decodes(RoleBindingSpec, { roleRef: { kind: 'Role', name: 'r' }, subjects }));
    assert.ok(decodes(ClusterRoleBindingSpec, { roleRef, subjects }));
  });

  test('REFUSED: a ClusterRoleBinding whose roleRef is a Role', () => {
    assert.ok(!decodes(ClusterRoleBindingSpec, { roleRef: { kind: 'Role', name: 'r' }, subjects: [] }));
  });

  test('REFUSED: a subject of kind User', () => {
    assert.ok(!decodes(RoleBindingSpec, { roleRef, subjects: [{ kind: 'User', name: 'x' }] }));
  });
});
