/**
 * A role's rule is refused at decode when it names what the api does not serve (`src/role.ts`): a resource outside the vocabulary, a verb
 * none of its resources take, `ownRun` off a run; and a binding's subject and role reference are closed words.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import {
  ClusterRoleBinding,
  ClusterRoleBindingSpec,
  Role,
  roleBindOf,
  RoleBinding,
  RoleBindingSpec,
  RoleRule,
  RoleSpec,
  RoleStatus,
} from 'objects';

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
      { kind: 'Agent', name: 'reviewer' },
      { kind: 'Step', workflow: 'tidy', name: 'plan', namespace: 'nemia' },
      { kind: 'Program', name: 'sweeper' },
    ];
    assert.ok(decodes(RoleBindingSpec, { roleRef: { kind: 'Role', name: 'r' }, subjects }));
    assert.ok(decodes(ClusterRoleBindingSpec, { roleRef, subjects }));
  });

  test('REFUSED: a ClusterRoleBinding whose roleRef is a Role', () => {
    assert.ok(!decodes(ClusterRoleBindingSpec, { roleRef: { kind: 'Role', name: 'r' }, subjects: [] }));
  });

  test('a subject of kind User decodes', () => {
    assert.ok(decodes(RoleBindingSpec, { roleRef, subjects: [{ kind: 'User', name: 'x' }] }));
  });
});

describe('a status of access', () => {
  const metadata = { name: 'x', creationTimestamp: '2026-01-01T00:00:00.000Z', resourceVersion: '1' };
  const head = (kind: string) => ({ apiVersion: 'nemia/v1', kind, metadata });
  const subjects = [{ kind: 'Agent', name: 'implementer' }];

  test('each of the three kinds decodes with the origin user or template', () => {
    for (const origin of ['user', 'template']) {
      const status = { origin };
      assert.ok(decodes(Role, { ...head('Role'), spec: { rules: [] }, status }));
      assert.ok(decodes(RoleBinding, { ...head('RoleBinding'), spec: { roleRef: { kind: 'Role', name: 'r' }, subjects }, status }));
      assert.ok(
        decodes(ClusterRoleBinding, {
          ...head('ClusterRoleBinding'),
          spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects },
          status: { origin, factory: 'f' },
        }),
      );
    }
  });

  test('REFUSED: an origin that is neither, and builtin, which names no record of these kinds', () => {
    assert.ok(!decodes(RoleStatus, { origin: 'person' }));
    assert.ok(!decodes(RoleStatus, { origin: 'builtin' }));
  });
});

test("a user's hold may end at a time that names its zone, and at nothing else", () => {
  const until = (expiresAt: unknown) =>
    decodes(RoleBindingSpec, { roleRef: { kind: 'Role', name: 'r' }, subjects: [{ kind: 'User', name: 'kim', expiresAt }] });
  for (const good of ['2026-12-31T18:00:00Z', '2026-12-31T18:00:00.000Z', '2026-12-31T18:00+02:00']) assert.ok(until(good), good);
  for (const bad of ['soon', '', '2026-12-31', '2026-12-31T18:00:00', '2026-02-30T18:00:00Z', '2026-12-31T25:00:00Z', 5])
    assert.ok(!until(bad), `REFUSED: ${bad}`);
});

test('roleBindOf keeps a field of the standing binding and of its other subjects that it does not read, either way', () => {
  const kim = { kind: 'User', name: 'kim', until: 'noon' } as const;
  const standing = {
    roleRef: { kind: 'Role', name: 'signer' },
    subjects: [kim, { kind: 'User', name: 'sam' }],
    until: 'midnight',
  } as const;
  assert.deepEqual(roleBindOf('off', 'signer', 'Role', 'sam', standing, null), { kind: 'write', spec: { ...standing, subjects: [kim] } });
  assert.deepEqual(roleBindOf('on', 'signer', 'Role', 'lee', standing, null), {
    kind: 'write',
    spec: { ...standing, subjects: [...standing.subjects, { kind: 'User', name: 'lee' }] },
  });
});
