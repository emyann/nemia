/**
 * Whether a write grants more than its writer holds (agent-orchestrator, src/role/escalation.ts, `escalationOf`), and whether a caller
 * mints or retires a credential of a user (`credentialVerdictOf`), as Kubernetes' RBAC prevents escalation: a Role, a ClusterRole or a
 * binding is written only by a caller that already holds every permission it would grant, at the scope it would grant it (a Role and a
 * RoleBinding in their factory, a ClusterRole and a ClusterRoleBinding store-wide); a token is minted for a user only by a caller that
 * holds every permission the user holds, in the same reach; and a proposal is approved only where the approver holds every rule of each
 * Role and binding it writes. A permission is one verb on one resource of one rule (a name of it where the rule names some, every name
 * where it names none), at one scope (a factory, or null for store-wide), judged by the roles' one judgement (`grantOf`) as a request of
 * no run: a rule limited to its holder's own run is held only by a writer that holds it unlimited. Kubernetes' `bind` and `escalate` verbs,
 * which let a caller grant what it does not hold, have no counterpart: nothing does. No caller but the user `owner` mints or retires a
 * credential that signs in `owner`, whatever its roles. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { OWNER_USER, type RoleRule } from 'objects';
import { grantOf } from '../src/role/grant.ts';
import type { BoundGrant, GrantCaller, GrantRequest } from './role-grant.contract.ts';

/**
 * What a write would grant at one scope: the factory a Role or a RoleBinding is in, or null for a ClusterRole or a ClusterRoleBinding
 * (store-wide), and the rules granted there.
 */
export type GrantedRules = { readonly scope: string | null; readonly rules: readonly RoleRule[] };

/** Whether a write stays within what its writer holds, or the first permission it would grant that the writer does not hold. */
export type Escalation = { readonly decision: 'within' } | { readonly decision: 'escalates'; readonly missing: GrantRequest };

/** Why a credential's mint or retirement is refused: it signs in `owner` and the caller is not `owner`, or it grants past the caller. */
export type CredentialRefusal = 'owner-credential' | 'escalates';

/** A credential's mint or retirement: allowed, or refused with its reason. */
export type CredentialVerdict = { readonly kind: 'allowed' } | { readonly kind: 'refused'; readonly reason: CredentialRefusal };

/** The names a permission of `rule` reaches: each it names, or every name (null) where it names none. */
const namesOf = (rule: RoleRule) => (rule.resourceNames.length === 0 ? [null] : rule.resourceNames);

/** The request one permission is: `verb` on `resource`, by `name`, at `scope`, in no run. */
const permissionOf = (verb: RoleRule['verbs'][number], resource: string, name: string | null, scope: string | null) =>
  ({ verb, resource, subresource: null, name, factory: scope, run: null }) satisfies GrantRequest;

/** Whether `writer`'s roles grant it `request`. */
const heldBy = (request: GrantRequest, writer: GrantCaller, bound: readonly BoundGrant[]) =>
  grantOf(request, writer, bound).decision === 'granted';

/** Whether `writer` holds every permission of `rule` at `scope`. */
const ruleHeld = (rule: RoleRule, scope: string | null, writer: GrantCaller, bound: readonly BoundGrant[]) =>
  rule.resources.every((resource) =>
    rule.verbs.every((verb) => namesOf(rule).every((name) => heldBy(permissionOf(verb, resource, name, scope), writer, bound))),
  );

/** Whether `writer` holds every permission `granted` would grant. */
const everyHeld = (writer: GrantCaller, bound: readonly BoundGrant[], granted: readonly GrantedRules[]) =>
  granted.every((g) => g.rules.every((rule) => ruleHeld(rule, g.scope, writer, bound)));

/** Whether `request` is one permission `granted` would grant. */
const isGranted = (request: GrantRequest, granted: readonly GrantedRules[]) =>
  request.run === null &&
  request.subresource === null &&
  granted.some(
    (g) =>
      g.scope === request.factory &&
      g.rules.some(
        (rule) =>
          rule.resources.includes(request.resource) &&
          rule.verbs.includes(request.verb) &&
          namesOf(rule).some((name) => name === request.name),
      ),
  );

const escalationOfSpec = spec<(writer: GrantCaller, bound: readonly BoundGrant[], granted: readonly GrantedRules[]) => Escalation>({
  ensures: {
    withinOnlyWhereEveryPermissionIsHeld: {
      description: 'A write stays within its writer only where the writer holds every permission it would grant, at the scope it grants it',
      condition: ({ input: [writer, bound, granted], output }) => output.decision === 'escalates' || everyHeld(writer, bound, granted),
    },
    withinWhereEveryPermissionIsHeld: {
      description: 'A write whose every permission its writer holds, at its scope, stays within: holding them is enough',
      condition: ({ input: [writer, bound, granted], output }) => !everyHeld(writer, bound, granted) || output.decision === 'within',
    },
    theMissingIsOneItWouldGrant: {
      description: 'The permission an escalation names is one the write would grant, at its scope, in no run',
      condition: ({ input: [, , granted], output }) => output.decision === 'within' || isGranted(output.missing, granted),
    },
    theMissingIsNotHeld: {
      description: 'The permission an escalation names is one the writer’s roles do not grant',
      condition: ({ input: [writer, bound], output }) => output.decision === 'within' || !heldBy(output.missing, writer, bound),
    },
  },
});

/** `escalationOf`'s type, which `src/role/escalation.ts` takes: whether a write grants more than its writer holds. */
export type EscalationOf = Implementation<typeof escalationOfSpec>;

/** Whether `grant` holds the user `user`: a User subject of its name, or the group of every caller. */
const holdsUser = (grant: BoundGrant, user: string) =>
  grant.subjects.some(
    (subject) =>
      (subject.kind === 'User' && subject.name === user) || (subject.kind === 'Group' && subject.name === 'system:authenticated'),
  );

const userGrantsOfSpec = spec<(user: string, bound: readonly BoundGrant[]) => readonly GrantedRules[]>({
  ensures: {
    eachIsABindingOfTheUser: {
      description: 'Each scope a user holds rules at is a binding that names the user, or every caller’s group, with that binding’s rules',
      condition: ({ input: [user, bound], output }) =>
        output.every((g) =>
          bound.some((grant) => holdsUser(grant, user) && grant.binding.namespace === g.scope && grant.rules.length === g.rules.length),
        ),
    },
    everyBindingOfTheUserIsOne: {
      description: 'Every binding that names the user, or every caller’s group, gives its rules at its scope',
      condition: ({ input: [user, bound], output }) =>
        bound.every(
          (grant) =>
            !holdsUser(grant, user) || output.some((g) => g.scope === grant.binding.namespace && g.rules.length === grant.rules.length),
        ),
    },
  },
});

/**
 * `userGrantsOf`'s type, which `src/role/escalation.ts` takes: what a user holds, as a mint for it would grant it, from every binding of
 * the store (each factory's RoleBindings and every ClusterRoleBinding, the built-in ones among them).
 */
export type UserGrantsOf = Implementation<typeof userGrantsOfSpec>;

/** Whether `caller` is the user `owner`. */
const isOwner = (caller: GrantCaller) => caller.kind === 'user' && caller.name === OWNER_USER;

const credentialVerdictOfSpec = spec<(caller: GrantCaller, user: string, escalation: Escalation) => CredentialVerdict>({
  ensures: {
    onlyTheOwnerReachesTheOwner: {
      description: 'No caller but the user owner mints or retires a credential that signs in owner, whatever its roles hold',
      condition: ({ input: [caller, user], output }) =>
        user !== OWNER_USER || isOwner(caller) || (output.kind === 'refused' && output.reason === 'owner-credential'),
    },
    neverPastTheCaller: {
      description: 'A credential that would grant a permission its caller does not hold is refused',
      condition: ({ input: [, , escalation], output }) => escalation.decision === 'within' || output.kind === 'refused',
    },
    escalationSaysSo: {
      description: 'Where the owner’s rule does not refuse it, a credential refused for granting past its caller says it escalates',
      condition: ({ input: [caller, user, escalation], output }) =>
        (user === OWNER_USER && !isOwner(caller)) ||
        escalation.decision === 'within' ||
        (output.kind === 'refused' && output.reason === 'escalates'),
    },
    allowedWithinTheCaller: {
      description: 'A credential of a user other than owner, or one the owner reaches, is allowed where it grants nothing past its caller',
      condition: ({ input: [caller, user, escalation], output }) =>
        !((user !== OWNER_USER || isOwner(caller)) && escalation.decision === 'within') || output.kind === 'allowed',
    },
  },
});

/**
 * `credentialVerdictOf`'s type, which `src/role/escalation.ts` takes: whether `caller` mints a token for `user` (its escalation: the
 * user's permissions against the caller's), or retires one of `user`'s (handed `within`, since a retirement grants nothing).
 */
export type CredentialVerdictOf = Implementation<typeof credentialVerdictOfSpec>;
