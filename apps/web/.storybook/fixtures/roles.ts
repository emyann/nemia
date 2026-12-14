/**
 * The roles, the bindings and the calls no role granted of the Roles page and its parts, for their stories (`Pages/RolesPage`,
 * `Store/RoleRules`, `Store/RoleBindings`, `Store/UngrantedCalls`): each typed by `objects`' own kinds, so a key the api adds or renames
 * fails the typecheck here first, and the handlers that answer the page's reads.
 */
import { http, HttpResponse } from 'msw';
import type { ClusterRole, ClusterRoleBinding, Role, RoleBinding, UngrantedCall, UngrantedRow } from 'objects';
import { heldBindingOf, heldRoleOf, type HeldBinding, type HeldRole } from '../../src/lib/roles';
import { refusal } from './refusal';

/** The factory every fixture here is in. */
export const FACTORY = 'nemia';

/** The instant every fixture is dated to, so a story draws the same words whatever day it is drawn on. */
const AT = '2026-11-15T18:00:00.000Z';

const meta = (name: string, namespace?: string) => ({
  name,
  ...(namespace === undefined ? {} : { namespace }),
  creationTimestamp: AT,
  resourceVersion: `${name}-1`,
});

/** One rule of a role. */
type Rule = Role['spec']['rules'][number];

/** The rule that names `resources` and `verbs`, over every name. */
export const rule = (resources: string[], verbs: Rule['verbs'], over: Partial<Rule> = {}) =>
  ({ resources, resourceNames: [], verbs, ...over }) satisfies Rule;

/** A Role of the factory, holding `rules`. */
export const roleOf = (name: string, rules: Rule[], namespace = FACTORY) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Role',
    metadata: meta(name, namespace),
    spec: { rules },
    status: { origin: 'user' },
  }) satisfies Role;

/** A ClusterRole holding `rules`, built in or the person's. */
export const clusterRoleOf = (name: string, rules: Rule[], origin: 'builtin' | 'user' = 'user') =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'ClusterRole',
    metadata: meta(name),
    spec: { rules },
    status: { origin },
  }) satisfies ClusterRole;

/** A RoleBinding of the factory that grants the role `role` of `kind` to `subjects`. */
export const bindingOf = (
  name: string,
  role: string,
  subjects: RoleBinding['spec']['subjects'],
  kind: 'Role' | 'ClusterRole' = 'Role',
  namespace = FACTORY,
) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'RoleBinding',
    metadata: meta(name, namespace),
    spec: { roleRef: { kind, name: role }, subjects },
    status: { origin: 'user' },
  }) satisfies RoleBinding;

/** A ClusterRoleBinding that grants the ClusterRole `role` to `subjects`. */
export const clusterBindingOf = (name: string, role: string, subjects: ClusterRoleBinding['spec']['subjects']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'ClusterRoleBinding',
    metadata: meta(name),
    spec: { roleRef: { kind: 'ClusterRole', name: role }, subjects },
    status: { origin: 'user' },
  }) satisfies ClusterRoleBinding;

/** The three built-in ClusterRoles, short of the rules the api holds in them. */
export const BUILTIN: ClusterRole[] = [
  clusterRoleOf('view', [rule(['runs', 'workflows'], ['get', 'list', 'watch'])], 'builtin'),
  clusterRoleOf('edit', [rule(['runs', 'runs/retry'], ['get', 'list', 'create'])], 'builtin'),
  clusterRoleOf('admin', [rule(['runs', 'runs/retry', 'roles', 'rolebindings'], ['get', 'list', 'create', 'update', 'delete'])], 'builtin'),
];

/** The factory's Roles: one the critic is bound to, with a rule of the own run and one that names its names. */
export const FACTORY_ROLES: Role[] = [
  roleOf('reviewer', [
    rule(['runs'], ['get', 'list']),
    rule(['runs/retry'], ['create'], { ownRun: true }),
    rule(['agents'], ['get'], { resourceNames: ['critic'] }),
  ]),
];

/** The factory's RoleBindings: the reviewer role to the agent critic and to the step build.review, and the built-in view to a program. */
export const FACTORY_BINDINGS: RoleBinding[] = [
  bindingOf('reviewer', 'reviewer', [
    { kind: 'Agent', name: 'critic' },
    { kind: 'Step', workflow: 'build', name: 'review' },
  ]),
  bindingOf('viewers', 'view', [{ kind: 'Program', name: 'land' }], 'ClusterRole'),
];

/** The store-wide roles: the three built-in and one the person wrote. */
export const CLUSTER_ROLES: ClusterRole[] = [...BUILTIN, clusterRoleOf('operator', [rule(['runs'], ['get'])])];

/** The store-wide bindings: the operator role to an agent of no factory and the built-in admin to a program in one factory. */
export const CLUSTER_BINDINGS: ClusterRoleBinding[] = [
  clusterBindingOf('operator', 'operator', [{ kind: 'Agent', name: 'operator' }]),
  clusterBindingOf('admins', 'admin', [{ kind: 'Program', name: 'land', namespace: FACTORY }]),
];

/** A row of the ungranted calls. */
type Row = UngrantedRow;

/** A row: who made the call, where it ran, the request and how many times it was recorded. */
export const rowOf = (
  subject: Row['subject'],
  place: { factory: string | null; workflow: string | null; step: string | null },
  request: Row['request'],
  count: number,
) => ({ subject, ...place, request, count }) satisfies Row;

/** The request `verb resource` that reached `factory`, whose command word is `command`. */
export const requestOf = (verb: Row['request']['verb'], resource: string, factory: string | null, command: string | null) =>
  ({ verb, resource, subresource: null, factory, command }) satisfies Row['request'];

/** The calls no role granted, one a story state: each offer the page makes has a row. */
export const ROWS = {
  /** A step's call, its agent holding no role: a new role and binding are offered. */
  create: rowOf(
    { kind: 'Agent', name: 'planner' },
    { factory: FACTORY, workflow: 'build', step: 'plan' },
    requestOf('list', 'workflows', FACTORY, 'get'),
    4,
  ),
  /** The critic's call, which a role written for it could hold: the rule is offered to add to it. */
  add: rowOf(
    { kind: 'Agent', name: 'critic' },
    { factory: FACTORY, workflow: null, step: null },
    requestOf('delete', 'runs', FACTORY, 'delete'),
    2,
  ),
  /** The critic's call that its role already grants. */
  granted: rowOf(
    { kind: 'Agent', name: 'critic' },
    { factory: FACTORY, workflow: null, step: null },
    requestOf('list', 'runs', FACTORY, 'get'),
    7,
  ),
  /** A call of a caller of no factory: a store-wide role and binding are offered. */
  storeWide: rowOf(
    { kind: 'Agent', name: 'ops' },
    { factory: null, workflow: null, step: null },
    requestOf('list', 'runs', null, 'get'),
    1,
  ),
  /** A call whose new role would take a name a role already holds. */
  taken: rowOf(
    { kind: 'Agent', name: 'reviewer' },
    { factory: FACTORY, workflow: null, step: null },
    requestOf('create', 'runs/retry', FACTORY, 'retry'),
    3,
  ),
  /** A call that reached a factory, seen from the store's page. */
  other: rowOf(
    { kind: 'Agent', name: 'planner' },
    { factory: 'acme', workflow: 'build', step: 'plan' },
    requestOf('get', 'runs', 'acme', 'get'),
    5,
  ),
} satisfies Record<string, Row>;


/** The roles of the factory and the ClusterRoles, as the page holds them. */
export const HELD_ROLES: HeldRole[] = [...FACTORY_ROLES, ...CLUSTER_ROLES].map(heldRoleOf);

/** The bindings of the factory and the ClusterRoleBindings, as the page holds them. */
export const HELD_BINDINGS: HeldBinding[] = [...FACTORY_BINDINGS, ...CLUSTER_BINDINGS].map(heldBindingOf);

/** A page of `items` of `kind`, as the api lists them. */
const listed = (kind: string, items: readonly unknown[]) => ({ apiVersion: 'nemia/v1', kind: `${kind}List`, metadata: { resourceVersion: '1' }, items });

/** A row as the call object the api lists, named by its place in the list. */
const callOf = (row: Row, at: number) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'UngrantedCall',
    metadata: {
      name: `call-${at}`,
      ...(row.request.factory === null ? {} : { namespace: row.request.factory }),
      creationTimestamp: '2026-11-15T10:00:00.000Z',
      resourceVersion: String(at),
    },
    status: { ...row, lastAt: '2026-11-15T10:00:00.000Z' },
  }) satisfies UngrantedCall;

/** The handlers that answer the page's reads with these rows and the roles and bindings of the factory and the store. */
export const reads = (rows: readonly Row[], over: { factoryRoles?: Role[]; factoryBindings?: RoleBinding[] } = {}) => [
  http.get('/api/ungrantedcalls', () => HttpResponse.json(listed('UngrantedCall', rows.map(callOf)))),
  http.get(`/api/namespaces/${FACTORY}/ungrantedcalls`, () =>
    HttpResponse.json(listed('UngrantedCall', rows.map(callOf).filter((call) => call.status.request.factory === FACTORY))),
  ),
  http.get(`/api/namespaces/${FACTORY}/roles`, () => HttpResponse.json(listed('Role', over.factoryRoles ?? FACTORY_ROLES))),
  http.get(`/api/namespaces/${FACTORY}/rolebindings`, () => HttpResponse.json(listed('RoleBinding', over.factoryBindings ?? FACTORY_BINDINGS))),
  http.get('/api/clusterroles', () => HttpResponse.json(listed('ClusterRole', CLUSTER_ROLES))),
  http.get('/api/clusterrolebindings', () => HttpResponse.json(listed('ClusterRoleBinding', CLUSTER_BINDINGS))),
];

/** The handlers of a read the api refuses, with its words. */
export const REFUSED_WORDS = 'the store could not be read: run nemia doctor';
export const refused = [http.get('/api/clusterroles', () => HttpResponse.json(refusal(500, REFUSED_WORDS), { status: 500 }))];
