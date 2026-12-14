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
 *
 * Proved here: what one permission asks of a writer (`permissionMissingOf`), what a user holds (`userGrantsOf`) and who mints or
 * retires a credential (`credentialVerdictOf`). Held by `test/escalation.test.ts`, as properties over generated scopes, rules and
 * holders, with a planted case for each: the four laws of `escalationOf`, over its scopes, rules, resources, verbs and names, and that
 * `userGrantsOf` gives each binding's own rules, not copies. The reason is the proof's size: under tsverify 0.10.3, `escalationOf` typed
 * by two of the four laws (within only where each permission of a write is held, and the one missing not held) did not finish in five
 * minutes; the laws go back into this contract when tsverify has `Pure<F>` for a function that answers one
 * permission. That the rules are the binding's own, not copies, compares objects, which tsverify does not prove.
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

/**
 * Why a credential's mint or retirement is refused: it signs in `owner` and the caller is not `owner`, or it grants past the caller. Each
 * is a cause code of the Status the api answers (`objects`' `ACCESS_REFUSALS`).
 */
export type CredentialRefusal = 'OwnerCredential' | 'Escalates';

/** A credential's mint or retirement: allowed, or refused with its reason. */
export type CredentialVerdict = { readonly kind: 'allowed' } | { readonly kind: 'refused'; readonly reason: CredentialRefusal };

/** Whether `writer`'s roles grant it `request`. */
const heldBy = (request: GrantRequest, writer: GrantCaller, bound: readonly BoundGrant[]) =>
  grantOf(request, writer, bound).decision === 'granted';

const permissionMissingOfSpec = spec<
  (request: GrantRequest, writer: GrantCaller, bound: readonly BoundGrant[]) => GrantRequest | undefined
>({
  ensures: {
    noneWhereHeld: {
      description: 'A permission the writer’s roles grant is not missing',
      condition: ({ input: [request, writer, bound], output }) => !heldBy(request, writer, bound) || output === undefined,
    },
    namedWhereNotHeld: {
      description: 'A permission the writer’s roles do not grant is named',
      condition: ({ input: [request, writer, bound], output }) => heldBy(request, writer, bound) || output !== undefined,
    },
    isTheRequest: {
      description: 'The permission named is the one asked',
      condition: ({ input: [request], output }) =>
        output === undefined ||
        (output.verb === request.verb &&
          output.resource === request.resource &&
          output.name === request.name &&
          output.factory === request.factory &&
          output.run === request.run &&
          output.subresource === request.subresource),
    },
  },
});

/** `permissionMissingOf`'s type, which `src/role/escalation.ts` takes: one permission, where the writer's roles do not grant it. */
export type PermissionMissingOf = Implementation<typeof permissionMissingOfSpec>;

/**
 * `escalationOf`'s type, which `src/role/escalation.ts` takes: whether a write grants more than its writer holds. Its four laws are held
 * by `test/escalation.test.ts`, not proved (see the top of this file).
 */
export type EscalationOf = (writer: GrantCaller, bound: readonly BoundGrant[], granted: readonly GrantedRules[]) => Escalation;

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
        user !== OWNER_USER || isOwner(caller) || (output.kind === 'refused' && output.reason === 'OwnerCredential'),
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
        (output.kind === 'refused' && output.reason === 'Escalates'),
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
