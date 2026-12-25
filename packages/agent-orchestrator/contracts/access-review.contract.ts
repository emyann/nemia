/**
 * What a caller is told when it asks whether it may do a call (agent-orchestrator, src/role/review.ts), as Kubernetes'
 * SelfSubjectAccessReview answers it: whether the call would be let through and why (`accessDecisionOf`), and which roles would let it
 * through where it would not (`rolesGrantingOf`).
 *
 * The first reads the judgement the call itself gets (`callJudged`, src/role/judged.verb.ts, over `callVerdictOf`), and never judges
 * again: a call let through, by a role or because its factory only records what no role grants, is allowed; a refused one is not. It parts
 * from the call in one place, on purpose: where the roles or an access mode could not be read, a session's call at `record` may still be
 * let through, and the answer here says it could not tell, never yes.
 *
 * The second asks the roles' one judgement (`grantOf`) of each role in turn, as if the caller were bound to it alone. A written role is
 * named only to a caller that may read it; one that would grant the call and is held back is said by `incomplete`, as Kubernetes'
 * SelfSubjectRulesReview says its list is, so an empty list that is complete says no role grants the call. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RoleRule } from 'objects';
import { grantOf } from '../src/role/grant.ts';
import type { CallVerdict } from './access-verdict.contract.ts';
import type { GrantCaller, GrantRequest, GrantRole } from './role-grant.contract.ts';

/** What the judgement of a call comes to, as the review reads it: its verdict, or that the roles or an access mode could not be read. */
export type ReviewedCall = { readonly kind: 'judged'; readonly verdict: CallVerdict } | { readonly kind: 'unread' };

/**
 * Why a call would be let through or not: `RoleGrants`, a role bound to the caller grants it; `FactoryRecords`, none does, and the
 * factory only records such a call; `NoRole`, none does, and a user is held to its roles; `PersonKeeps`, none does, and the person keeps
 * the call; `OutsideFactory`, none does, and a session writes into another factory than its own; `FactoryRefuses`, none does, and a
 * factory refuses such a call; `Unread`, the roles or an access mode could not be read.
 */
export type AccessReason =
  | 'RoleGrants'
  | 'FactoryRecords'
  | 'NoRole'
  | 'PersonKeeps'
  | 'OutsideFactory'
  | 'FactoryRefuses'
  | 'Unread';

/** Whether the call would be let through, and why. */
export type AccessDecided = { readonly allowed: boolean; readonly reason: AccessReason };

const accessDecisionSpec = spec<(call: ReviewedCall) => AccessDecided>({
  ensures: {
    neverYesUnread: {
      description: 'Where the roles or an access mode could not be read, the answer is never yes, and says so',
      condition: ({ input: [call], output }) => call.kind !== 'unread' || (!output.allowed && output.reason === 'Unread'),
    },
    onlyUnreadSaysUnread: {
      description: 'The answer says it could not tell only where the roles or an access mode could not be read',
      condition: ({ input: [call], output }) => output.reason !== 'Unread' || call.kind === 'unread',
    },
    allowedAsTheCallIs: {
      description: 'A judged call is allowed exactly where the call itself is not refused',
      condition: ({ input: [call], output }) => call.kind === 'unread' || output.allowed === (call.verdict.kind !== 'refused'),
    },
    aGrantIsSaidApart: {
      description: 'An allowed call says whether a role grants it or its factory only records it',
      condition: ({ input: [call], output }) =>
        call.kind === 'unread' ||
        ((output.reason === 'RoleGrants') === (call.verdict.kind === 'granted') &&
          (output.reason === 'FactoryRecords') === (call.verdict.kind === 'recorded')),
    },
    aRefusalSaysWhatRefuses: {
      description:
        'A refused call says what refuses it: a user with no role, the person who keeps it, a write outside the factory, or else a factory',
      condition: ({ input: [call], output }) =>
        call.kind === 'unread' ||
        call.verdict.kind !== 'refused' ||
        output.reason ===
          (call.verdict.by === 'user'
            ? 'NoRole'
            : call.verdict.by === 'person'
              ? 'PersonKeeps'
              : call.verdict.by === 'outside'
                ? 'OutsideFactory'
                : 'FactoryRefuses'),
    },
  },
});

/** `accessDecisionOf`'s type, which `src/role/review.ts` takes: what the caller is told of a call, from the judgement the call gets. */
export type AccessDecisionOf = Implementation<typeof accessDecisionSpec>;

/**
 * A role that could be bound for a call: itself, its rules, and whether the caller may see it (`seen`: a built-in one always, a written
 * one where the caller's roles let it read that role).
 */
export type ReviewedRole = { readonly role: GrantRole; readonly rules: readonly RoleRule[]; readonly seen: boolean };

/** The roles that would let a call through, as its caller may see them, and whether one it may not see is left out (`incomplete`). */
export type RolesGranting = { readonly roles: readonly GrantRole[]; readonly incomplete: boolean };

/** Whether `candidate`, bound to every caller, would grant `request` to `caller`, by the roles' one judgement. */
const wouldGrant = (request: GrantRequest, caller: GrantCaller, candidate: ReviewedRole) =>
  grantOf(request, caller, [
    {
      binding: { kind: 'ClusterRoleBinding', name: candidate.role.name, namespace: null },
      subjects: [{ kind: 'Group', name: 'system:authenticated' }],
      role: candidate.role,
      rules: candidate.rules,
    },
  ]).decision === 'granted';

/** Whether `a` and `b` name one role. */
const sameRole = (a: GrantRole, b: GrantRole) => a.kind === b.kind && a.name === b.name;

const rolesGrantingSpec = spec<(request: GrantRequest, caller: GrantCaller, candidates: readonly ReviewedRole[]) => RolesGranting>({
  ensures: {
    onlyASeenRoleThatGrants: {
      description: 'Each role named is one handed that the caller may see and that would grant the call if it were bound to it',
      condition: ({ input: [request, caller, candidates], output }) =>
        output.roles.every((role) =>
          candidates.some((one) => one.seen && sameRole(one.role, role) && wouldGrant(request, caller, one)),
        ),
    },
    everySeenRoleThatGrants: {
      description: 'Every role the caller may see that would grant the call is named',
      condition: ({ input: [request, caller, candidates], output }) =>
        candidates.every(
          (one) => !one.seen || !wouldGrant(request, caller, one) || output.roles.some((role) => sameRole(one.role, role)),
        ),
    },
    aHeldBackRoleIsSaid: {
      description: 'Where a role the caller may not see would grant the call, the list is said incomplete',
      condition: ({ input: [request, caller, candidates], output }) =>
        candidates.every((one) => one.seen || !wouldGrant(request, caller, one) || output.incomplete),
    },
    incompleteOnlyWhereOneIsHeldBack: {
      description: 'The list is said incomplete only where a role the caller may not see would grant the call',
      condition: ({ input: [request, caller, candidates], output }) =>
        !output.incomplete || candidates.some((one) => !one.seen && wouldGrant(request, caller, one)),
    },
  },
});

/**
 * `rolesGrantingOf`'s type, which `src/role/review.ts` takes: which of the roles that could be bound would let the caller's call through,
 * as the caller may see them.
 */
export type RolesGrantingOf = Implementation<typeof rolesGrantingSpec>;
