/**
 * What a caller that asks whether it may do a call is answered (`callReviewed`): the judgement the call itself gets (`callJudged`), said in
 * a word, and, where it is refused, the roles that would let it through. It writes nothing, and never says yes where something could not
 * be read.
 */
import { Cause, Effect, Exit } from 'effect';
import type { AccessDecision, RoleRule } from 'objects';
import { builtinClusterRoles } from './builtin.ts';
import type { GrantCaller, GrantRequest } from './grant.ts';
import { grantOf } from './grant.ts';
import { boundGrantsFor } from './grant.verb.ts';
import { callJudged } from './judged.verb.ts';
import { accessDecisionOf, rolesGrantingOf, type ReviewedRole } from './review.ts';
import { RoleDoor, type RoleDoorShape } from './role.store.ts';

/** What a list of written roles is read as: each in its namespace, seen where a role bound to the caller lets it read that one. */
const written = Effect.fnUntraced(function* (door: RoleDoorShape, kind: 'Role' | 'ClusterRole', factory: string | null, who: GrantCaller) {
  const roles = yield* (kind === 'Role' ? door.roles : door.clusterRoles).list(factory);
  if (roles.length === 0) return [];
  const bound = yield* boundGrantsFor(factory);
  const resource = kind === 'Role' ? 'roles' : 'clusterroles';
  const seen = (name: string) =>
    grantOf({ verb: 'get', resource, subresource: null, name, factory, run: null }, who, bound).decision === 'granted';
  return roles
    .map(
      ({ name, spec }) =>
        ({ role: { kind, name }, rules: spec.rules satisfies readonly RoleRule[], seen: seen(name) }) satisfies ReviewedRole,
    )
    .sort((a, b) => (a.role.name < b.role.name ? -1 : 1));
});

/**
 * Each role that could be bound for a call in `factory`: the built-in ones as they are served, which every caller may see, then the written
 * ClusterRoles, then the factory's Roles, each by name.
 */
const candidatesFor = Effect.fnUntraced(function* (factory: string | null, who: GrantCaller) {
  const door = yield* RoleDoor;
  const builtin = builtinClusterRoles(new Date(0).toISOString()).map(
    ({ metadata, spec }) =>
      ({ role: { kind: 'ClusterRole', name: metadata.name }, rules: spec.rules, seen: true }) satisfies ReviewedRole as ReviewedRole,
  );
  const clusterRoles = yield* written(door, 'ClusterRole', null, who);
  return [...builtin, ...clusterRoles, ...(factory === null ? [] : yield* written(door, 'Role', factory, who))];
});

/**
 * Whether `request` of `who` would be let through, why, and, where it would not, the roles that would let it through, as `who` may see
 * them. It never fails: what could not be read is said by `evaluationError`, logged with its cause.
 * @param request What the call asks, in the words a role rule names it.
 * @param who Who asks, of its own call.
 * @param held Whether the person keeps the call.
 * @param everywhere Whether the call, which names no factory, is asked about in every one (`callJudged`).
 * @param serves The factories a shared program serves (`callJudged`).
 */
export const callReviewed = Effect.fnUntraced(function* (
  request: GrantRequest,
  who: GrantCaller,
  held: boolean,
  everywhere: boolean,
  serves: readonly string[] = [],
) {
  const call = yield* callJudged(request, who, held, everywhere, serves);
  const decided = accessDecisionOf(call);
  const unread = Effect.fnUntraced(function* (what: string, cause: Cause.Cause<unknown>) {
    yield* Effect.logWarning(`a call asked about was not reviewed whole, since ${what}: ${Cause.pretty(cause)}`);
    return { ...decided, roles: [], incomplete: true, evaluationError: what } satisfies AccessDecision;
  });
  if (call.kind === 'unread') return yield* unread(call.what, call.cause);
  if (decided.allowed) return { ...decided, roles: [], incomplete: false } satisfies AccessDecision;
  const candidates = yield* Effect.exit(candidatesFor(request.factory, who));
  if (Exit.isFailure(candidates)) return yield* unread('the roles that would allow the call could not be read', candidates.cause);
  return { ...decided, ...rolesGrantingOf(request, who, candidates.value) } satisfies AccessDecision;
});
