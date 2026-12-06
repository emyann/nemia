/**
 * Whether a write grants more than its writer holds (`escalationOf`), what a user holds (`userGrantsOf`) and whether a caller mints or
 * retires a credential (`credentialVerdictOf`), proved by `contracts/escalation.contract.ts`: Kubernetes' prevention of escalation, with
 * no `bind` or `escalate` verb. Pure.
 */
import type { RoleRule } from 'objects';
import type { CredentialVerdictOf, EscalationOf, PermissionMissingOf, UserGrantsOf } from '../../contracts/escalation.contract.ts';
import type { BoundGrant, GrantCaller, GrantRequest } from '../../contracts/role-grant.contract.ts';
import { grantOf } from './grant.ts';

export type { CredentialVerdict, Escalation, GrantedRules } from '../../contracts/escalation.contract.ts';

/**
 * The names a permission of `rule` reaches: each it names, or every name (null) where it names none.
 * @param rule The rule.
 */
const namesOf = (rule: RoleRule) => (rule.resourceNames.length === 0 ? [null] : rule.resourceNames);

/**
 * The permission `request`, where `writer`'s roles do not grant it, or undefined where they do.
 * @param request One permission, as a request of no run.
 * @param writer Who writes.
 * @param bound Every binding of the store, each with its role's rules.
 */
export const permissionMissingOf: PermissionMissingOf = (request, writer, bound) =>
  grantOf(request, writer, bound).decision === 'granted' ? undefined : request;

/**
 * The first permission of `rule` at `scope` that `writer` does not hold, or undefined where it holds each.
 * @param rule The rule a write would grant.
 * @param scope The factory it would grant it in, or null for store-wide.
 * @param writer Who writes.
 * @param bound Every binding of the store, each with its role's rules.
 */
const missingOf = (rule: RoleRule, scope: string | null, writer: GrantCaller, bound: readonly BoundGrant[]) =>
  rule.resources
    .flatMap((resource) =>
      rule.verbs.flatMap((verb) =>
        namesOf(rule).map((name) => ({ verb, resource, subresource: null, name, factory: scope, run: null }) satisfies GrantRequest),
      ),
    )
    .map((request) => permissionMissingOf(request, writer, bound))
    .find((missing) => missing !== undefined);

/**
 * Whether `writer` holds every permission `granted` would grant, or the first it does not.
 * @param writer Who writes.
 * @param bound Every binding of the store, each with its role's rules.
 * @param granted What the write would grant, by scope.
 */
export const escalationOf: EscalationOf = (writer, bound, granted) => {
  const missing = granted.flatMap((g) => g.rules.map((rule) => missingOf(rule, g.scope, writer, bound))).find((one) => one !== undefined);
  return missing === undefined ? { decision: 'within' } : { decision: 'escalates', missing };
};

/**
 * What `user` holds: the rules of each binding that names it or the group of every caller, at that binding's scope.
 * @param user The user's name.
 * @param bound Every binding of the store, each with its role's rules.
 */
export const userGrantsOf: UserGrantsOf = (user, bound) =>
  bound
    .filter((grant) =>
      grant.subjects.some(
        (subject) =>
          (subject.kind === 'User' && subject.name === user) || (subject.kind === 'Group' && subject.name === 'system:authenticated'),
      ),
    )
    .map((grant) => ({ scope: grant.binding.namespace, rules: grant.rules }));

/**
 * Whether `caller` mints or retires a credential of `user`: refused for `owner`'s unless the caller is `owner`, and for one that grants
 * past its caller.
 * @param caller Who asks.
 * @param user The user the credential signs in.
 * @param escalation Whether the credential stays within what the caller holds (a retirement is handed `within`).
 */
export const credentialVerdictOf: CredentialVerdictOf = (caller, user, escalation) => {
  if (user === 'owner' && !(caller.kind === 'user' && caller.name === 'owner')) return { kind: 'refused', reason: 'owner-credential' };
  if (escalation.decision === 'escalates') return { kind: 'refused', reason: 'escalates' };
  return { kind: 'allowed' };
};
