/**
 * What a caller that asks whether it may do a call is told, proved by `contracts/access-review.contract.ts`: whether the call would be let
 * through and why (`accessDecisionOf`), read off the call's own judgement, and which roles would let it through (`rolesGrantingOf`),
 * each asked of the roles' one judgement (`grantOf`). Pure.
 */
import type { AccessDecisionOf, ReviewedRole, RolesGrantingOf } from '../../contracts/access-review.contract.ts';
import type { GrantCaller, GrantRequest } from './grant.ts';
import { grantOf } from './grant.ts';

export type { ReviewedRole } from '../../contracts/access-review.contract.ts';

/**
 * Whether a call would be let through, and why: as the call's own judgement has it, and never where that could not be read.
 * @param call What the judgement of the call came to (`callJudged`).
 */
export const accessDecisionOf: AccessDecisionOf = (call) => {
  if (call.kind === 'unread') return { allowed: false, reason: 'Unread' };
  const { verdict } = call;
  if (verdict.kind === 'granted') return { allowed: true, reason: 'RoleGrants' };
  if (verdict.kind === 'recorded') return { allowed: true, reason: 'FactoryRecords' };
  if (verdict.by === 'session') return { allowed: false, reason: 'SessionBarred' };
  if (verdict.by === 'user') return { allowed: false, reason: 'NoRole' };
  if (verdict.by === 'person') return { allowed: false, reason: 'PersonKeeps' };
  if (verdict.by === 'outside') return { allowed: false, reason: 'OutsideFactory' };
  return { allowed: false, reason: 'FactoryRefuses' };
};

/**
 * Whether `candidate`, bound to every caller, would grant `request` to `caller`.
 * @param request What the call asks.
 * @param caller Who calls.
 * @param candidate The role.
 */
const wouldGrant = (request: GrantRequest, caller: GrantCaller, candidate: ReviewedRole) =>
  grantOf(request, caller, [
    {
      binding: { kind: 'ClusterRoleBinding', name: candidate.role.name, namespace: null },
      subjects: [{ kind: 'Group', name: 'system:authenticated' }],
      role: candidate.role,
      rules: candidate.rules,
    },
  ]).decision === 'granted';

/**
 * Which of `candidates` would let `request` of `caller` through if it were bound to them, in their order, as it may see them; and whether
 * one it may not see is left out (`incomplete`).
 * @param request What the call asks.
 * @param caller Who calls.
 * @param candidates The roles that could be bound, each with its rules and whether the caller may see it.
 */
export const rolesGrantingOf: RolesGrantingOf = (request, caller, candidates) => ({
  roles: candidates.filter((one) => one.seen && wouldGrant(request, caller, one)).map((one) => one.role),
  incomplete: candidates.some((one) => !one.seen && wouldGrant(request, caller, one)),
});
