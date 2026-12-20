/**
 * Nemia's three built-in store-wide roles, Kubernetes' user-facing ClusterRoles `view`, `edit` and `admin`: what each grants
 * (`builtinGrants`, proved by `contracts/builtin-roles.contract.ts`) and the ClusterRoles it makes of them, computed over objects' rule
 * vocabulary so an endpoint the api gains is covered the day it is served. Served read-only.
 */
import {
  ACCESS_RESOURCES,
  ANSWER_RESOURCES,
  MACHINE_RESOURCES,
  OWNER_USER,
  RULE_VOCABULARY,
  type ClusterRole,
  type ClusterRoleBinding,
  API_VERSION,
  type RoleRule,
} from 'objects';
import type { AdminAlone, BuiltinGrants, BuiltinRoleName } from '../../contracts/builtin-roles.contract.ts';

/** The built-in roles' names, in the order they are served. */
export const BUILTIN_ROLE_NAMES: readonly BuiltinRoleName[] = ['view', 'edit', 'admin'];

/**
 * Whether the built-in role `role` grants `verb` on `resource`: `admin` everything; `edit` everything but what grants or reveals access,
 * what answers what waits on a person and the writes of the machine; `view` the reads of the rest.
 * @param role The built-in role.
 * @param resource A resource as a rule writes it: a plural, or `<plural>/<sub-resource>`.
 * @param verb One of the seven verbs.
 * @param access The resources that grant or reveal access, each a plural covering its sub-resources.
 * @param answers The resources that answer what waits on a person, each matched whole.
 * @param machine The resources that act on the machine outside every factory, each a plural covering its sub-resources: only
 * `admin` writes them.
 */
export const builtinGrants: BuiltinGrants = (role, resource, verb, access, answers, machine) => {
  if (role === 'admin') return true;
  if (isUnder(resource, access) || answers.includes(resource)) return false;
  const reads = verb === 'get' || verb === 'list' || verb === 'watch';
  if (role === 'edit') return reads || !isUnder(resource, machine);
  return reads;
};

/**
 * Whether `resource` is one of `under`, or a sub-resource of one.
 * @param resource A resource as a rule writes it.
 * @param under Plurals, each covering its sub-resources.
 */
const isUnder = (resource: string, under: readonly string[]) =>
  under.some((a) => resource === a || (resource.startsWith(a) && resource.charAt(a.length) === '/'));

/**
 * Whether `verb` on `resource` is `admin`'s alone, beside the answers: what grants or reveals access, or a write of the machine. The api
 * refuses such a call unless a role grants it, at every access mode.
 * @param resource A resource as a rule writes it.
 * @param verb One of the seven verbs.
 * @param access The resources that grant or reveal access.
 * @param machine The resources that act on the machine outside every factory.
 */
export const adminAlone: AdminAlone = (resource, verb, access, machine) =>
  isUnder(resource, access) || (!(verb === 'get' || verb === 'list' || verb === 'watch') && isUnder(resource, machine));

/** The rules of the built-in role `role`: one per resource of the vocabulary, with the verbs it grants there. */
const rulesOf = (role: BuiltinRoleName) =>
  RULE_VOCABULARY.flatMap((entry) => {
    const verbs = entry.verbs.filter((verb) =>
      builtinGrants(role, entry.resource, verb, ACCESS_RESOURCES, ANSWER_RESOURCES, MACHINE_RESOURCES),
    );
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
 * The name of the built-in ClusterRole that lets the instructions reviewer read a factory and propose in it, and of the RoleBinding that
 * gives it to the Agent `themis` in every factory (`system:instructions-review`).
 */
const INSTRUCTIONS_REVIEW_NAME = 'system:instructions-review';

/** The built-in roles served beside `view`, `edit` and `admin`: their names, held for Nemia. */
export const SYSTEM_ROLE_NAMES: readonly string[] = [DISCOVERY_NAME, INSTRUCTIONS_REVIEW_NAME];

/**
 * The built-in ClusterRoles, `view`, `edit` and `admin`, then `system:discovery` and `system:instructions-review` (what `view` grants, and
 * the filing of a proposal, which only a person's approval applies), with origin `builtin`.
 * @param at The time they are said to have been made: the one the caller fixes, so the objects do not change between reads.
 */
export const builtinClusterRoles = (at: string) =>
  [
    ...BUILTIN_ROLE_NAMES.map((name) => ({ name, rules: rulesOf(name) })),
    { name: DISCOVERY_NAME, rules: [...DISCOVERY_RULES] },
    {
      name: INSTRUCTIONS_REVIEW_NAME,
      rules: [...rulesOf('view'), { resources: ['proposals'], resourceNames: [], verbs: ['create'] } satisfies RoleRule],
    },
  ].map(
    ({ name, rules }) =>
      ({
        apiVersion: API_VERSION,
        kind: 'ClusterRole',
        metadata: { name, creationTimestamp: at, resourceVersion: '0' },
        spec: { rules },
        status: { origin: 'builtin' },
      }) satisfies ClusterRole,
  );

/**
 * The name of the built-in RoleBinding, in every factory, that lets the stats reviewer (the Agent `argus`) read that factory
 * (`system:stats-review`).
 */
const STATS_REVIEW_NAME = 'system:stats-review';

/** The Agent the built-in `system:stats-review` binding names: the builtin stats reviewer (`workflows/agents/argus.md`). */
const STATS_REVIEWER = 'argus';

/** The Agent the built-in `system:instructions-review` binding names: the builtin instructions reviewer (`workflows/agents/themis.md`). */
const INSTRUCTIONS_REVIEWER = 'themis';

/** The names of the built-in RoleBindings every factory has, held for Nemia. */
export const BUILTIN_BINDING_NAMES: readonly string[] = [STATS_REVIEW_NAME, INSTRUCTIONS_REVIEW_NAME];

/**
 * The built-in RoleBindings of the factory `factory`, one for the agent of each builtin workflow, so it works on its own factory in any
 * factory, as Kubernetes binds its system components, and on no other: `system:stats-review`, the ClusterRole `view` to the stats reviewer,
 * and `system:instructions-review`, the ClusterRole of that name to the instructions reviewer.
 * @param factory The factory the bindings are in.
 * @param at The time they are said to have been made.
 */
export const builtinRoleBindings = (factory: string, at: string) =>
  (
    [
      [STATS_REVIEW_NAME, 'view', STATS_REVIEWER],
      [INSTRUCTIONS_REVIEW_NAME, INSTRUCTIONS_REVIEW_NAME, INSTRUCTIONS_REVIEWER],
    ] as const
  ).map(
    ([name, role, agent]) =>
      ({
        apiVersion: API_VERSION,
        kind: 'RoleBinding',
        metadata: { name, namespace: factory, creationTimestamp: at, resourceVersion: '0' },
        spec: {
          roleRef: { kind: 'ClusterRole', name: role },
          subjects: [{ kind: 'Agent', name: agent }],
        },
        status: { origin: 'builtin' },
      }) as const,
  );

/** The name of the built-in ClusterRoleBinding that binds `admin` to the user `owner` (`system:owner`), as `system:masters` is bound to
 * `cluster-admin`. */
export const OWNER_BINDING_NAME = 'system:owner';

/**
 * The built-in ClusterRoleBindings: `system:owner`, which binds `admin` to the user `owner`, so the owner is granted as any user is, by a
 * binding; and `system:discovery`, which grants the role of that name to the group of every caller, as Kubernetes
 * binds its `system:discovery` to `system:authenticated`. No built-in binding names an agent: Nemia is bound as any agent is, in each
 * factory.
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
  ] as const satisfies readonly ClusterRoleBinding[];
