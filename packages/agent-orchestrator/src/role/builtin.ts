/**
 * Nemia's three built-in store-wide roles, Kubernetes' user-facing ClusterRoles `view`, `edit` and `admin`: what each grants
 * (`builtinGrants`, proved by `contracts/builtin-roles.contract.ts`) and the ClusterRoles it makes of them, computed over objects' rule
 * vocabulary so an endpoint the api gains is covered the day it is served. Served read-only.
 */
import { ACCESS_RESOURCES, RULE_VOCABULARY, type ClusterRole, API_VERSION, type RoleRule } from 'objects';
import type { BuiltinGrants, BuiltinRoleName } from '../../contracts/builtin-roles.contract.ts';

/** The built-in roles' names, in the order they are served. */
export const BUILTIN_ROLE_NAMES: readonly BuiltinRoleName[] = ['view', 'edit', 'admin'];

/**
 * Whether the built-in role `role` grants `verb` on `resource`: `admin` everything; `edit` everything but what grants or reveals access;
 * `view` the reads of the rest.
 * @param role The built-in role.
 * @param resource A resource as a rule writes it: a plural, or `<plural>/<sub-resource>`.
 * @param verb One of the seven verbs.
 * @param access The resources that grant or reveal access, each a plural covering its sub-resources.
 */
export const builtinGrants: BuiltinGrants = (role, resource, verb, access) => {
  if (role === 'admin') return true;
  const isAccess = access.some((a) => resource === a || (resource.startsWith(a) && resource.charAt(a.length) === '/'));
  if (isAccess) return false;
  if (role === 'edit') return true;
  return verb === 'get' || verb === 'list' || verb === 'watch';
};

/** The rules of the built-in role `role`: one per resource of the vocabulary, with the verbs it grants there. */
const rulesOf = (role: BuiltinRoleName) =>
  RULE_VOCABULARY.flatMap((entry) => {
    const verbs = entry.verbs.filter((verb) => builtinGrants(role, entry.resource, verb, ACCESS_RESOURCES));
    return verbs.length === 0 ? [] : [{ resources: [entry.resource], resourceNames: [], verbs } satisfies RoleRule];
  });

/**
 * The built-in ClusterRoles, `view`, `edit` and `admin`, with origin `builtin`.
 * @param at The time they are said to have been made: the one the caller fixes, so the objects do not change between reads.
 */
export const builtinClusterRoles = (at: string) =>
  BUILTIN_ROLE_NAMES.map(
    (name) =>
      ({
        apiVersion: API_VERSION,
        kind: 'ClusterRole',
        metadata: { name, creationTimestamp: at, resourceVersion: '0' },
        spec: { rules: rulesOf(name) },
        status: { origin: 'builtin' },
      }) satisfies ClusterRole,
  );
