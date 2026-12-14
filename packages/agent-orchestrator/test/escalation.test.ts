/**
 * The laws of `escalationOf` and the identity `userGrantsOf` keeps, held as properties over generated scopes, rules and holders
 * (`contracts/escalation.contract.ts` says why they are not proved: the proof's size under tsverify 0.10.3). Each law is the contract's
 * sentence, read of one run, and each has a planted implementation that breaks it, which the same property must refuse.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Arbitrary, Effect, Schema } from 'effect';
import type { RoleRule } from 'objects';
import type { BoundGrant, GrantCaller, GrantRequest } from '../contracts/role-grant.contract.ts';
import type { EscalationOf, GrantedRules, UserGrantsOf } from '../contracts/escalation.contract.ts';
import { grantOf } from '../src/role/grant.ts';
import { escalationOf, userGrantsOf } from '../src/role/escalation.ts';

const SCOPES = [null, 'f1', 'f2'] as const;
const RESOURCES = ['runs', 'cards'] as const;
const VERBS = ['get', 'list', 'create'] as const;
const NAMES = ['a', 'b'] as const;
const WRITER = { kind: 'user', name: 'u' } satisfies GrantCaller;

const literal = <const T>(values: readonly T[]) =>
  Arbitrary.map(Arbitrary.schema(Schema.Literals(values.map((_, index) => index))), (index) => values[Number(index)]);
const some = <A>(item: Arbitrary.Arbitrary<A>, minLength: number, maxLength: number) => Arbitrary.array(item, { minLength, maxLength });

const ruleArb = Arbitrary.map(
  Arbitrary.all({
    resources: some(literal(RESOURCES), 1, 2),
    verbs: some(literal(VERBS), 1, 2),
    resourceNames: some(literal(NAMES), 0, 2),
  }),
  (rule) => rule satisfies RoleRule,
);

const grantArb = Arbitrary.map(
  Arbitrary.all({ namespace: literal(SCOPES), holder: literal(['u', 'v']), rules: some(ruleArb, 0, 2) }),
  ({ namespace, holder, rules }) =>
    ({
      binding: { kind: namespace === null ? 'ClusterRoleBinding' : 'RoleBinding', name: 'b', namespace },
      subjects: [{ kind: 'User', name: holder }],
      role: { kind: 'ClusterRole', name: 'r' },
      rules,
    }) satisfies BoundGrant,
);

type EscalationInput = { readonly bound: readonly BoundGrant[]; readonly granted: readonly GrantedRules[] };

const escalationInputArb = Arbitrary.map(
  Arbitrary.all({
    bound: some(grantArb, 0, 3),
    granted: some(Arbitrary.all({ scope: literal(SCOPES), rules: some(ruleArb, 0, 2) }), 0, 2),
    derived: literal(['yes', 'no']),
  }),
  ({ bound, granted, derived }) =>
    ({
      bound,
      granted: derived === 'yes' ? bound.map((grant) => ({ scope: grant.binding.namespace, rules: grant.rules.slice(0, 1) })) : granted,
    }) satisfies EscalationInput,
);

const permissionsOf = (granted: readonly GrantedRules[]) =>
  granted.flatMap((g) =>
    g.rules.flatMap((rule) =>
      rule.resources.flatMap((resource) =>
        rule.verbs.flatMap((verb) =>
          (rule.resourceNames.length === 0 ? [null] : rule.resourceNames).map(
            (name) => ({ verb, resource, subresource: null, name, factory: g.scope, run: null }) satisfies GrantRequest,
          ),
        ),
      ),
    ),
  );

const heldBy = (request: GrantRequest, input: EscalationInput) => grantOf(request, WRITER, input.bound).decision === 'granted';

const everyHeld = (input: EscalationInput) => permissionsOf(input.granted).every((request) => heldBy(request, input));

const isOneItWouldGrant = (request: GrantRequest, input: EscalationInput) =>
  permissionsOf(input.granted).some(
    (one) =>
      one.verb === request.verb &&
      one.resource === request.resource &&
      one.name === request.name &&
      one.factory === request.factory &&
      request.run === null &&
      request.subresource === null,
  );

type Law = (input: EscalationInput, output: ReturnType<EscalationOf>) => boolean;

const LAWS = {
  withinOnlyWhereEveryPermissionIsHeld: (input, output) => output.decision === 'escalates' || everyHeld(input),
  withinWhereEveryPermissionIsHeld: (input, output) => !everyHeld(input) || output.decision === 'within',
  theMissingIsOneItWouldGrant: (input, output) => output.decision === 'within' || isOneItWouldGrant(output.missing, input),
  theMissingIsNotHeld: (input, output) => output.decision === 'within' || !heldBy(output.missing, input),
} satisfies Record<string, Law>;

const ANY_PERMISSION = { verb: 'get', resource: 'runs', subresource: null, name: null, factory: null, run: null } satisfies GrantRequest;

const PLANTED = {
  withinOnlyWhereEveryPermissionIsHeld: () => ({ decision: 'within' }),
  withinWhereEveryPermissionIsHeld: () => ({ decision: 'escalates', missing: ANY_PERMISSION }),
  theMissingIsOneItWouldGrant: () => ({ decision: 'escalates', missing: { ...ANY_PERMISSION, resource: 'nothing' } }),
  theMissingIsNotHeld: (_writer, _bound, granted) => ({
    decision: 'escalates',
    missing: permissionsOf(granted)[0] ?? ANY_PERMISSION,
  }),
} satisfies Record<keyof typeof LAWS, EscalationOf>;

const check = <A>(arbitrary: Arbitrary.Arbitrary<A>, property: (value: A) => boolean) =>
  Effect.runPromise(Arbitrary.checkEffect(arbitrary, property, { runs: 400, seed: 20261206 }));

const lawHolds = (law: Law, implementation: EscalationOf) =>
  check(escalationInputArb, (input) => law(input, implementation(WRITER, input.bound, input.granted)));

for (const [name, law] of Object.entries(LAWS)) {
  const planted = PLANTED[name as keyof typeof LAWS];
  test(`escalationOf keeps ${name}, and the property refuses an implementation that breaks it`, async () => {
    const real = await lawHolds(law, escalationOf);
    assert.equal(real._tag, 'Passed', Arbitrary.formatCheckFailure(real));
    const broken = await lawHolds(law, planted);
    assert.equal(broken._tag, 'Falsified');
  });
}

const userInputArb = some(grantArb, 0, 4);

const holdsUser = (grant: BoundGrant) => grant.subjects.some((subject) => subject.kind === 'User' && subject.name === 'u');

const keepsIdentity = (implementation: UserGrantsOf) => (bound: readonly BoundGrant[]) => {
  const output = implementation('u', bound);
  return (
    output.every((g) => bound.some((grant) => holdsUser(grant) && grant.binding.namespace === g.scope && grant.rules === g.rules)) &&
    bound.every((grant) => !holdsUser(grant) || output.some((g) => g.scope === grant.binding.namespace && g.rules === grant.rules))
  );
};

test('userGrantsOf gives each binding of the user its own rules, not copies of them, and the property refuses a copy', async () => {
  const real = await check(userInputArb, keepsIdentity(userGrantsOf));
  assert.equal(real._tag, 'Passed', Arbitrary.formatCheckFailure(real));
  const copying: UserGrantsOf = (user, bound) => userGrantsOf(user, bound).map((g) => ({ scope: g.scope, rules: [...g.rules] }));
  const broken = await check(userInputArb, keepsIdentity(copying));
  assert.equal(broken._tag, 'Falsified');
});
