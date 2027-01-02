/**
 * Nemia's three built-in store-wide roles, Kubernetes' user-facing ClusterRoles `view`, `edit` and `admin`: what each grants
 * (`builtinGrants`, proved by `contracts/builtin-roles.contract.ts`) and the ClusterRoles it makes of them, computed over objects' rule
 * vocabulary so an endpoint the api gains is covered the day it is served; and beside them a role for each act `admin` does not give
 * (`KEPT_ROLE_NAMES`), which the owner holds and hands on. Served read-only.
 */
import {
  ACCESS_RESOURCES,
  ANSWER_RESOURCES,
  GATE_RESOURCES,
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
 * Whether the built-in role `role` grants `verb` on `resource`: none the answer of a gate that names a role; `admin` everything else;
 * `edit` everything but what grants or reveals access, what answers what waits on a person and the writes of the machine; `view` the reads
 * of the rest.
 * @param role The built-in role.
 * @param resource A resource as a rule writes it: a plural, or `<plural>/<sub-resource>`.
 * @param verb One of the seven verbs.
 * @param access The resources that grant or reveal access, each a plural covering its sub-resources.
 * @param answers The resources that answer what waits on a person, each matched whole.
 * @param machine The resources that act on the machine outside every factory, each a plural covering its sub-resources: only
 * `admin` writes them.
 * @param gates The resources that answer a gate that names a role, each matched whole.
 */
export const builtinGrants: BuiltinGrants = (role, resource, verb, access, answers, machine, gates) => {
  if (gates.includes(resource)) return false;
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
      builtinGrants(role, entry.resource, verb, ACCESS_RESOURCES, ANSWER_RESOURCES, MACHINE_RESOURCES, GATE_RESOURCES),
    );
    return verbs.length === 0 ? [] : [{ resources: [entry.resource], resourceNames: [], verbs } satisfies RoleRule];
  });

/** The name of Nemia's built-in ClusterRole and ClusterRoleBinding that grant discovery and health to every caller (`system:discovery`). */
export const DISCOVERY_NAME = 'system:discovery';

/**
 * What `system:discovery` grants: reading the api's discovery and its health, who the caller is (`selfsubjectreview`) and whether it may do
 * a call (`selfsubjectaccessreviews`), both of which Kubernetes grants every user through `system:basic-user`, and the view catalog, which
 * takes nothing, answers everyone the same and says nothing of the store: every caller may.
 */
const DISCOVERY_RULES = [
  { resources: ['discovery', 'health'], resourceNames: [], verbs: ['get'] },
  { resources: ['selfsubjectreview'], resourceNames: [], verbs: ['get'] },
  { resources: ['selfsubjectaccessreviews'], resourceNames: [], verbs: ['create'] },
  { resources: ['view-catalog'], resourceNames: [], verbs: ['get'] },
] as const satisfies readonly RoleRule[];

/** The name of the built-in RoleBinding that lets the instructions reviewer (the Agent `themis`) read a factory
 * (`system:instructions-review`). */
const INSTRUCTIONS_REVIEW_NAME = 'system:instructions-review';

/** The name of the built-in ClusterRole and ClusterRoleBinding by which the user `owner` answers every gate that names a role
 * (`system:gates`): a hold of its own, since `admin` grants none. */
export const GATES_NAME = 'system:gates';

/** What `system:gates` grants: answering every gate that names a role, whichever the role. */
const GATES_RULES = [{ resources: [...GATE_RESOURCES], resourceNames: [], verbs: ['create'] }] satisfies readonly RoleRule[];

/**
 * The acts `admin` does not give a user, each the name of the built-in ClusterRole that does: approving a proposal it made itself,
 * approving one that widens access, filing code from a catalog nobody vouched for (and vouching for one), and changing a factory's
 * instruction. Each is asked as a gate that names a role asks its own (`gateAnswerOf`), so the user `owner` holds them all by
 * `system:gates`, and hands one on by a binding.
 */
export const KEPT_ROLE_NAMES = ['own-proposals', 'wider-access', 'unvouched-code', 'factory-instruction'] as const;

/** One of `KEPT_ROLE_NAMES`. */
export type KeptRole = (typeof KEPT_ROLE_NAMES)[number];

/** What the built-in role of the kept act `name` grants: the answer asked by that name, and nothing else. */
const keptRules = (name: KeptRole) => [{ resources: [...GATE_RESOURCES], resourceNames: [name], verbs: ['create'] }] satisfies RoleRule[];

/** The built-in roles served beside `view`, `edit` and `admin`: their names, held for Nemia. */
export const SYSTEM_ROLE_NAMES: readonly string[] = [DISCOVERY_NAME, GATES_NAME, ...KEPT_ROLE_NAMES];

/**
 * The built-in ClusterRoles, `view`, `edit` and `admin`, then `system:discovery`, `system:gates` and the role of each kept act, with origin
 * `builtin`.
 * @param at The time they are said to have been made: the one the caller fixes, so the objects do not change between reads.
 */
export const builtinClusterRoles = (at: string) =>
  [
    ...BUILTIN_ROLE_NAMES.map((name) => ({ name, rules: rulesOf(name) })),
    { name: DISCOVERY_NAME, rules: [...DISCOVERY_RULES] },
    { name: GATES_NAME, rules: [...GATES_RULES] },
    ...KEPT_ROLE_NAMES.map((name) => ({ name, rules: keptRules(name) })),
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
 * and `system:instructions-review`, `view` to the instructions reviewer, whose corrections a person answers at a gate.
 * @param factory The factory the bindings are in.
 * @param at The time they are said to have been made.
 */
export const builtinRoleBindings = (factory: string, at: string) =>
  (
    [
      [STATS_REVIEW_NAME, 'view', STATS_REVIEWER],
      [INSTRUCTIONS_REVIEW_NAME, 'view', INSTRUCTIONS_REVIEWER],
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
 * binding; `system:gates`, which lets the user `owner` answer every gate that names a role; and `system:discovery`, which grants the role
 * of that name to the group of every caller, as Kubernetes binds its `system:discovery` to `system:authenticated`. No built-in binding
 * names an agent: Nemia is bound as any agent is, in each factory.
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
      metadata: { name: GATES_NAME, creationTimestamp: at, resourceVersion: '0' },
      spec: {
        roleRef: { kind: 'ClusterRole', name: GATES_NAME },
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
