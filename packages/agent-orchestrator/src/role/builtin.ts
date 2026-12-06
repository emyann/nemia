/**
 * Nemia's three built-in store-wide roles, Kubernetes' user-facing ClusterRoles `view`, `edit` and `admin`: what each grants
 * (`builtinGrants`, proved by `contracts/builtin-roles.contract.ts`) and the ClusterRoles it makes of them, computed over objects' rule
 * vocabulary so an endpoint the api gains is covered the day it is served. Served read-only.
 */
import {
  ACCESS_RESOURCES,
  OWNER_USER,
  RULE_VOCABULARY,
  type ClusterRole,
  type ClusterRoleBinding,
  API_VERSION,
  type RoleRule,
} from 'objects';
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

/** The name of Nemia's built-in ClusterRole and ClusterRoleBinding that grant discovery and health to every caller (`system:discovery`). */
export const DISCOVERY_NAME = 'system:discovery';

/**
 * What `system:discovery` grants: reading the api's discovery and its health, and who the caller is (`selfsubjectreview`, which Kubernetes
 * grants every user through `system:basic-user`), which every caller may.
 */
const DISCOVERY_RULES = [
  { resources: ['discovery', 'health'], resourceNames: [], verbs: ['get'] },
  { resources: ['selfsubjectreview'], resourceNames: [], verbs: ['get'] },
] as const satisfies readonly RoleRule[];

/**
 * The built-in ClusterRoles, `view`, `edit` and `admin`, then `system:discovery`, with origin `builtin`.
 * @param at The time they are said to have been made: the one the caller fixes, so the objects do not change between reads.
 */
export const builtinClusterRoles = (at: string) =>
  [...BUILTIN_ROLE_NAMES.map((name) => ({ name, rules: rulesOf(name) })), { name: DISCOVERY_NAME, rules: [...DISCOVERY_RULES] }].map(
    ({ name, rules }) =>
      ({
        apiVersion: API_VERSION,
        kind: 'ClusterRole',
        metadata: { name, creationTimestamp: at, resourceVersion: '0' },
        spec: { rules },
        status: { origin: 'builtin' },
      }) satisfies ClusterRole,
  );

/** The name of the built-in ClusterRoleBinding that grants Nemia's agent the commands the person asks first (`system:nemia`). */
export const NEMIA_BINDING_NAME = 'system:nemia';

/** The name of the built-in ClusterRoleBinding that binds `admin` to the user `owner` (`system:owner`), as `system:masters` is bound to
 * `cluster-admin`. */
export const OWNER_BINDING_NAME = 'system:owner';

/**
 * The built-in ClusterRoleBindings: `system:owner`, which binds `admin` to the user `owner`, so the owner is granted as any user is, by a
 * binding; `system:discovery`, which grants the role of that name to the group of every caller, as Kubernetes
 * binds its `system:discovery` to `system:authenticated`; and `system:nemia`, which binds `edit` to the agent `nemia`, so what her chat
 * asks the person first (and the person said yes to) is a call a role grants, as Kubernetes binds its own components.
 * @param at The time they are said to have been made.
 */
export const builtinClusterRoleBindings = (at: string) =>
  [
    {
      apiVersion: API_VERSION,
      kind: 'ClusterRoleBinding',
      metadata: { name: OWNER_BINDING_NAME, creationTimestamp: at, resourceVersion: '0' },
      spec: {
        roleRef: { kind: 'ClusterRole', name: 'admin' },
        subjects: [{ kind: 'User', name: OWNER_USER }],
      },
      status: { origin: 'builtin' },
    },
    {
      apiVersion: API_VERSION,
      kind: 'ClusterRoleBinding',
      metadata: { name: DISCOVERY_NAME, creationTimestamp: at, resourceVersion: '0' },
      spec: {
        roleRef: { kind: 'ClusterRole', name: DISCOVERY_NAME },
        subjects: [{ kind: 'Group', name: 'system:authenticated' }],
      },
      status: { origin: 'builtin' },
    },
    {
      apiVersion: API_VERSION,
      kind: 'ClusterRoleBinding',
      metadata: { name: NEMIA_BINDING_NAME, creationTimestamp: at, resourceVersion: '0' },
      spec: {
        roleRef: { kind: 'ClusterRole', name: 'edit' },
        subjects: [{ kind: 'Agent', name: 'nemia' }],
      },
      status: { origin: 'builtin' },
    },
  ] as const satisfies readonly ClusterRoleBinding[];
