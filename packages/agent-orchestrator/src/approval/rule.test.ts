/**
 * `proposalRuleReach`'s two full laws, which its contract states narrowed (tsverify card p25m): a rule every pair of which the roles grant,
 * of an agent they grant the approval of proposals, reaches past nothing, whatever the number of its verbs; and a rule that covers any pair
 * the roles do not grant reaches past it, not only by its first pair. Held here over every rule and set of bindings a seeded walk draws
 * from a small world of resources, names and verbs, and on the fixtures the confirm refuses and lets through.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { RoleRule } from 'objects';
import type { ChangeVerb, ProposalRule } from '../../contracts/proposal-approval.contract.ts';
import type { BoundGrant } from '../../contracts/role-grant.contract.ts';
import { grantOf } from '../role/grant.ts';
import { proposalRuleReach } from './rule.ts';

const RESOURCES = ['workflows', 'agents', 'skills'];
const NAMES = ['build', 'review', 'implementer'];
const VERBS: readonly ChangeVerb[] = ['create', 'update', 'delete'];
const SITE = { agent: 'nemia', factory: 'acme' };

/** A seeded generator, so a failure is the same input on every run. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** Some of `all`, each kept with even odds, at least `least` of them. */
const someOf = <T>(all: readonly T[], next: () => number, least: number) => {
  const kept = all.filter(() => next() < 0.5);
  return kept.length >= least ? kept : all.slice(0, least);
};

const ruleOf = (next: () => number) =>
  ({
    id: 'r',
    resources: someOf(RESOURCES, next, 1),
    resourceNames: someOf(NAMES, next, 0),
    verbs: someOf(VERBS, next, 1),
    widens: next() < 0.5,
    proposedBy: [],
  }) satisfies ProposalRule;

const roleRuleOf = (next: () => number) =>
  ({
    resources: [...someOf([...RESOURCES, 'proposals/approve'], next, 1)],
    resourceNames: someOf(NAMES, next, 0),
    verbs: someOf(VERBS, next, 1),
  }) satisfies RoleRule;

/** One binding of the agent's own (or another's, or a cluster-wide one), holding `rules`. */
const bindingOf = (next: () => number) => {
  const cluster = next() < 0.3;
  return {
    binding: cluster
      ? { kind: 'ClusterRoleBinding', name: 'b', namespace: null }
      : { kind: 'RoleBinding', name: 'b', namespace: SITE.factory },
    subjects: [{ kind: 'Agent', name: next() < 0.8 ? SITE.agent : 'other' }],
    role: { kind: cluster ? 'ClusterRole' : 'Role', name: 'r' },
    rules: Array.from({ length: 1 + Math.floor(next() * 2) }, () => roleRuleOf(next)),
  } satisfies BoundGrant;
};

const grantedAt = (
  bound: readonly BoundGrant[],
  resource: string,
  verb: ChangeVerb,
  name: string | null,
  subresource: string | null = null,
) =>
  grantOf(
    { verb, resource, subresource, name, factory: SITE.factory, run: null },
    { kind: 'subject', holds: 'agent', name: SITE.agent, factory: SITE.factory, run: null, step: null, workflow: null },
    bound,
  ).decision === 'granted';

/** Whether the roles grant the pair at every name the rule names (at none, where it names none). */
const grantedFor = (bound: readonly BoundGrant[], rule: ProposalRule, resource: string, verb: ChangeVerb) =>
  rule.resourceNames.length === 0
    ? grantedAt(bound, resource, verb, null)
    : rule.resourceNames.every((n) => grantedAt(bound, resource, verb, n));

test('the full laws: a rule wholly granted reaches past nothing, and a rule ungranted at any pair reaches past it', () => {
  const next = seeded(7);
  let granted = 0;
  let ungranted = 0;
  for (let i = 0; i < 4000; i++) {
    const rule = ruleOf(next);
    const bound = Array.from({ length: Math.floor(next() * 4) }, () => bindingOf(next));
    const pairs = rule.resources.flatMap((r) => rule.verbs.map((v) => [r, v] as const));
    const approves = grantedAt(bound, 'proposals', 'create', null, 'approve');
    const past = proposalRuleReach(rule, SITE, bound);
    const said = JSON.stringify({ rule, bound });
    assert.equal(
      past.some((p) => p.resource === 'proposals/approve' && p.verb === 'create'),
      !approves,
      said,
    );
    const own = past.filter((p) => p.resource !== 'proposals/approve');
    if (pairs.every(([r, v]) => grantedFor(bound, rule, r, v))) {
      granted++;
      assert.deepEqual(own, [], said);
    } else {
      ungranted++;
      for (const [r, v] of pairs.filter(([r, v]) => !grantedFor(bound, rule, r, v)))
        assert.ok(
          own.some((p) => p.resource === r && p.verb === v),
          `${v} ${r} is named past: ${said}`,
        );
      assert.equal(own.length, pairs.filter(([r, v]) => !grantedFor(bound, rule, r, v)).length, said);
    }
  }
  assert.ok(granted > 50 && ungranted > 50, `both sides drawn: ${granted} granted, ${ungranted} not`);
});

const roleOf = (rules: RoleRule[]) =>
  ({
    binding: { kind: 'RoleBinding', name: 'b', namespace: SITE.factory },
    subjects: [{ kind: 'Agent', name: SITE.agent }],
    role: { kind: 'Role', name: 'r' },
    rules,
  }) satisfies BoundGrant;

test('REFUSED past its roles: a rule over agents where the roles grant workflows/update alone, the approval ungranted, and every name over some', () => {
  const rule: ProposalRule = {
    id: 'r',
    resources: ['workflows', 'agents'],
    resourceNames: [],
    verbs: ['update'],
    widens: false,
    proposedBy: [],
  };
  const approval: RoleRule = { resources: ['proposals/approve'], resourceNames: [], verbs: ['create'] };
  const workflows: RoleRule = { resources: ['workflows'], resourceNames: [], verbs: ['update'] };
  assert.deepEqual(proposalRuleReach(rule, SITE, [roleOf([approval, workflows])]), [{ resource: 'agents', verb: 'update' }]);
  assert.deepEqual(proposalRuleReach({ ...rule, resources: ['workflows'] }, SITE, [roleOf([workflows])]), [
    { resource: 'proposals/approve', verb: 'create' },
  ]);
  const some: RoleRule = { ...workflows, resourceNames: ['build'] };
  const everyName: ProposalRule = { ...rule, resources: ['workflows'] };
  assert.deepEqual(proposalRuleReach(everyName, SITE, [roleOf([approval, some])]), [{ resource: 'workflows', verb: 'update' }]);
  assert.deepEqual(proposalRuleReach({ ...everyName, resourceNames: ['build'] }, SITE, [roleOf([approval, some])]), []);
  assert.deepEqual(proposalRuleReach(everyName, SITE, [roleOf([approval, workflows])]), []);
});
