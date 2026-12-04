/**
 * Whether the roles bound to a caller grant a request (`grantOf`), proved by `contracts/role-grant.contract.ts`: the person is
 * granted everything, as the built-in `admin` holds them; a subject, where one rule of one binding that holds it covers the request.
 * Pure.
 */
import type { RoleRule, RoleSubject } from 'objects';
import type { BoundGrant, GrantBinding, GrantCaller, GrantOf, GrantRequest } from '../../contracts/role-grant.contract.ts';
import type { TokenGrantsOf } from '../../contracts/token-grants.contract.ts';

export type { BoundGrant, GrantAnswer, GrantBy, GrantCaller, GrantRequest } from '../../contracts/role-grant.contract.ts';

type Subject = Extract<GrantCaller, { readonly kind: 'subject' }>;

/**
 * The resource a rule names for `request`: its resource, and `<resource>/<sub-resource>` where it has one.
 * @param request The request.
 */
const resourceOf = (request: GrantRequest) =>
  request.subresource === null ? request.resource : request.resource + '/' + request.subresource;

/**
 * The factory `subject` of `binding` names: its own, else a RoleBinding's; null (none) for a ClusterRoleBinding's with none.
 * @param subject A subject of the binding.
 * @param binding The binding.
 */
const namespaceOf = (subject: Exclude<RoleSubject, { readonly kind: 'Group' }>, binding: GrantBinding) =>
  subject.namespace !== undefined ? subject.namespace : binding.namespace;

/**
 * Whether `subject`, a subject of `binding`, is `caller`: the group of every caller is; else its kind is what the caller's token was
 * minted for, its names the caller's.
 * @param subject A subject of the binding.
 * @param binding The binding.
 * @param caller The caller.
 */
const isCaller = (subject: RoleSubject, binding: GrantBinding, caller: Subject) => {
  if (subject.kind === 'Group') return subject.name === 'system:authenticated';
  const namespace = namespaceOf(subject, binding);
  if (namespace !== null && namespace !== caller.factory) return false;
  if (subject.kind === 'Agent') return caller.holds === 'agent' && subject.name === caller.name;
  if (subject.kind === 'Program') return caller.holds === 'program' && subject.name === caller.name;
  return caller.holds !== 'program' && caller.step !== null && caller.step === subject.name && caller.workflow === subject.workflow;
};

/**
 * Whether `grant` holds `caller`: one of its subjects is the caller.
 * @param grant One binding with its rules.
 * @param caller The caller.
 */
const holds = (grant: BoundGrant, caller: Subject) => grant.subjects.some((subject) => isCaller(subject, grant.binding, caller));

/**
 * Whether `grant`'s binding covers `request`'s factory: a ClusterRoleBinding every one, a RoleBinding its own.
 * @param grant One binding with its rules.
 * @param request The request.
 */
const inScope = (grant: BoundGrant, request: GrantRequest) =>
  grant.binding.namespace === null || grant.binding.namespace === request.factory;

/**
 * Whether `rule` covers `request` of `caller`: its resource, its verb, its name where the rule names any, and its own run where limited.
 * @param rule The rule.
 * @param request The request.
 * @param caller The caller.
 */
const covers = (rule: RoleRule, request: GrantRequest, caller: Subject) =>
  rule.resources.includes(resourceOf(request)) &&
  rule.verbs.includes(request.verb) &&
  (rule.resourceNames.length === 0 || (request.name !== null && rule.resourceNames.includes(request.name))) &&
  (rule.ownRun !== true || (request.run !== null && request.run === caller.run));

/**
 * Whether the roles bound to `caller` grant `request`, and by what.
 * @param request The request's attributes.
 * @param caller Who calls.
 * @param bound Every binding that could hold the caller, each with its role's rules.
 */
export const grantOf: GrantOf = (request, caller, bound) => {
  if (caller.kind === 'person') return { decision: 'granted', by: { kind: 'person' } };
  const grant = bound.find((one) => holds(one, caller) && inScope(one, request) && one.rules.some((rule) => covers(rule, request, caller)));
  const rule = grant?.rules.find((candidate) => covers(candidate, request, caller));
  if (grant === undefined || rule === undefined) return { decision: 'ungranted' };
  return { decision: 'granted', by: { kind: 'binding', binding: grant.binding, role: grant.role, rule } };
};

/**
 * Whether `grant` holds the group of every caller (`system:authenticated`).
 * @param grant One binding with its rules.
 */
const holdsEveryCaller = (grant: BoundGrant) =>
  grant.subjects.some((subject) => subject.kind === 'Group' && subject.name === 'system:authenticated');

/**
 * The grants a caller presenting an agent's standing token is judged by: each role the token holds, bound by the token to the agent it was
 * minted for alone, in its factory (store-wide where it has none), and of what the store binds only the bindings of the
 * group of every caller.
 * @param token The token: its name, the agent it was minted for and its factory.
 * @param roles Each role it holds with its rules as the store keeps them.
 * @param bound Every binding that could hold the caller, each with its role's rules.
 */
export const tokenGrantsOf: TokenGrantsOf = (token, roles, bound) => [
  ...roles.map((held) => ({
    binding: { kind: 'Token' as const, name: token.name, namespace: token.factory },
    subjects: [{ kind: 'Agent' as const, name: token.agent }],
    role: held.role,
    rules: held.rules,
  })),
  ...bound.filter((grant) => grant.binding.kind !== 'Token' && holdsEveryCaller(grant)),
];
