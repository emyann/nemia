/**
 * Whether the roles bound to a caller grant a request (`grantOf`), proved by `contracts/role-grant.contract.ts`: nobody is granted but
 * by a binding that holds the caller (a User subject the user of its name, the built-in `system:owner` the user `owner`), where one rule of
 * one binding covers the request. Pure.
 */
import type { RoleRule, RoleSubject } from 'objects';
import type {
  BoundGrant,
  GrantBinding,
  GrantCaller,
  GrantOf,
  GrantRequest,
  GrantedSomewhere,
} from '../../contracts/role-grant.contract.ts';

export type { BoundGrant, GrantAnswer, GrantBy, GrantCaller, GrantReach, GrantRequest } from '../../contracts/role-grant.contract.ts';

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
const namespaceOf = (subject: Exclude<RoleSubject, { readonly kind: 'Group' | 'User' }>, binding: GrantBinding) =>
  subject.namespace !== undefined ? subject.namespace : binding.namespace;

/**
 * Whether a session in no factory (`caller.factory` null: a store-wide session, Nemia's) is held where `subject` names its factory: by a
 * ClusterRoleBinding's subject that names none, and by a RoleBinding's subject that names none or the binding's own, so a RoleBinding in
 * one factory binds a store-wide agent there, its grant kept to that factory by the binding's scope (`inScope`). A program in no factory is
 * a shared one that acts where it does not serve: no RoleBinding holds it, since the factory that wrote one means its own program.
 * @param subject A subject of the binding that names an agent, a step or a program.
 * @param binding The binding.
 */
const storeWideHeld = (subject: Exclude<RoleSubject, { readonly kind: 'Group' | 'User' }>, binding: GrantBinding) =>
  subject.kind === 'Program'
    ? subject.namespace === undefined && binding.namespace === null
    : subject.namespace === undefined || (binding.namespace !== null && subject.namespace === binding.namespace);

/**
 * Whether `subject`, a subject of `binding`, is `caller`: the group of every caller is; else its kind is what the caller's token was
 * minted for, its names the caller's, in the factory it names, else the binding's; a store-wide session wherever `storeWideHeld` says.
 * @param subject A subject of the binding.
 * @param binding The binding.
 * @param caller The caller.
 */
const isCaller = (subject: RoleSubject, binding: GrantBinding, caller: GrantCaller) => {
  if (subject.kind === 'Group') return subject.name === 'system:authenticated';
  if (subject.kind === 'User') return caller.kind === 'user' && subject.name === caller.name;
  if (caller.kind === 'user') return false;
  const namespace = namespaceOf(subject, binding);
  if (caller.factory === null ? !storeWideHeld(subject, binding) : namespace !== null && namespace !== caller.factory) return false;
  if (subject.kind === 'Agent') return caller.holds === 'agent' && subject.name === caller.name;
  if (subject.kind === 'Program') return caller.holds === 'program' && subject.name === caller.name;
  return caller.holds !== 'program' && caller.step !== null && caller.step === subject.name && caller.workflow === subject.workflow;
};

/**
 * Whether `grant` holds `caller`: one of its subjects is the caller.
 * @param grant One binding with its rules.
 * @param caller The caller.
 */
const holds = (grant: BoundGrant, caller: GrantCaller) => grant.subjects.some((subject) => isCaller(subject, grant.binding, caller));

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
const covers = (rule: RoleRule, request: GrantRequest, caller: GrantCaller) =>
  rule.resources.includes(resourceOf(request)) &&
  rule.verbs.includes(request.verb) &&
  (rule.resourceNames.length === 0 || (request.name !== null && rule.resourceNames.includes(request.name))) &&
  (rule.ownRun !== true || (request.run !== null && caller.kind === 'subject' && request.run === caller.run));

/**
 * Whether the roles bound to `caller` grant `request`, and by what.
 * @param request The request's attributes.
 * @param caller Who calls.
 * @param bound Every binding that could hold the caller, each with its role's rules.
 */
export const grantOf: GrantOf = (request, caller, bound) => {
  const grant = bound.find((one) => holds(one, caller) && inScope(one, request) && one.rules.some((rule) => covers(rule, request, caller)));
  const rule = grant?.rules.find((candidate) => covers(candidate, request, caller));
  if (grant === undefined || rule === undefined) return { decision: 'ungranted' };
  return { decision: 'granted', by: { binding: grant.binding, role: grant.role, rule } };
};

/**
 * Whether some rule of some binding that holds `caller` names `reach`'s resource and verb, in any factory and of any name: what the MCP
 * port lists its tools by. A rule limited to its holder's own run counts for a session alone.
 * @param reach The verb, resource and sub-resource asked.
 * @param caller Who calls.
 * @param bound Every binding of the store, each with its role's rules.
 */
export const grantedSomewhere: GrantedSomewhere = (reach, caller, bound) =>
  bound.some(
    (grant) =>
      holds(grant, caller) &&
      grant.rules.some(
        (rule) =>
          rule.resources.includes(resourceOf({ ...reach, name: null, factory: null, run: null })) &&
          rule.verbs.includes(reach.verb) &&
          (rule.ownRun !== true || caller.kind === 'subject'),
      ),
  );
