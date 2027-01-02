/**
 * The roles, the bindings and the calls no role granted of the Roles page and its parts, for their stories (`Pages/RolesPage`,
 * `Store/RoleRules`, `Store/UngrantedCalls`): each typed by `objects`' own kinds, so a key the api adds or renames
 * fails the typecheck here first, and the handlers that answer the page's reads and its writes.
 */
import { http, HttpResponse } from 'msw';
import type {
  ClusterRole,
  ClusterRoleBinding,
  Role,
  RoleBinding,
  SelfSubjectAccessReviewSpec,
  UngrantedCall,
  UngrantedRow,
  User,
} from 'objects';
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

/** A role whose holders answer a gate, as a gate that names it asks. */
const SIGNER = roleOf('signer', [
  rule(['runs/approve', 'runs/retry'], ['create']),
  rule(['gates/answer'], ['create'], { resourceNames: ['signer'] }),
]);

/** The factory's Roles with `signer` among them. */
export const ACCESS_ROLES: Role[] = [...FACTORY_ROLES, SIGNER];

/**
 * The factory's bindings with users among them: `signers`, by a name that is not its role's, to `owner`, a user and an agent; and
 * `readers`, kept by the factory's template, to a user.
 */
export const ACCESS_BINDINGS: RoleBinding[] = [
  ...FACTORY_BINDINGS,
  bindingOf('signers', 'signer', [
    { kind: 'User', name: 'owner' },
    { kind: 'User', name: 'kim' },
    { kind: 'Agent', name: 'critic' },
  ]),
  { ...bindingOf('readers', 'view', [{ kind: 'User', name: 'lee' }], 'ClusterRole'), status: { origin: 'template' } },
];

/** The store's bindings with a user among them: `operators`, by a name that is not its role's, to `owner` and a user. */
export const ACCESS_CLUSTER_BINDINGS: ClusterRoleBinding[] = [
  ...CLUSTER_BINDINGS,
  clusterBindingOf('operators', 'operator', [
    { kind: 'User', name: 'owner' },
    { kind: 'User', name: 'kim' },
  ]),
];

/** Each write a story made, in order: what it wrote, by its plural and name, and the body it sent. */
export const written: { at: string; body: unknown }[] = [];

/** The roles and bindings of the factory and of the store as the fixtures say them. */
const AT_REST = {
  roles: ACCESS_ROLES,
  bindings: ACCESS_BINDINGS,
  clusterRoles: CLUSTER_ROLES,
  clusterBindings: ACCESS_CLUSTER_BINDINGS,
};

/** The same as a story's writes left them. */
const standing = { ...AT_REST };

/** A story's `beforeEach`: the roles and bindings stand as the fixtures say, and nothing was written. */
export const accessStands = () => {
  Object.assign(standing, AT_REST);
  written.length = 0;
};

/** A `beforeEach` as `accessStands`, with `roles` and `bindings` standing beside the fixtures' own. */
export const accessStandsWith =
  ({ roles = [], bindings = [] }: { roles?: readonly Role[]; bindings?: readonly RoleBinding[] }) =>
  () => {
    accessStands();
    Object.assign(standing, { roles: [...ACCESS_ROLES, ...roles], bindings: [...ACCESS_BINDINGS, ...bindings] });
  };

/** `items` with `one` in the place of the item of its name, or after them. */
const withOne = <T extends { metadata: { name: string } }>(items: readonly T[], one: T) =>
  items.some((item) => item.metadata.name === one.metadata.name)
    ? items.map((item) => (item.metadata.name === one.metadata.name ? one : item))
    : [...items, one];

/** The item named `name`, or the 404 of the api. */
const named = (items: readonly { metadata: { name: string } }[], name: unknown) => {
  const found = items.find((item) => item.metadata.name === name);
  return found ? HttpResponse.json(found) : HttpResponse.json(refusal(404, `there is no ${String(name)}`), { status: 404 });
};

/** A write's answer: what it wrote, by its plural and name, the body it sent, and how it is kept. */
type Answer = (at: string, body: unknown, keep: () => Role | RoleBinding | ClusterRole | ClusterRoleBinding) => Response;

/** The handlers of the store's roles and bindings, each read as the writes left it, a write answered by `answer`. */
const storeActs = (answer: Answer) => [
  http.get('/api/clusterroles', () => HttpResponse.json(listed('ClusterRole', standing.clusterRoles))),
  http.get('/api/clusterrolebindings', () => HttpResponse.json(listed('ClusterRoleBinding', standing.clusterBindings))),
  http.get('/api/clusterroles/:name', ({ params }) => named(standing.clusterRoles, params.name)),
  http.get('/api/clusterrolebindings/:name', ({ params }) => named(standing.clusterBindings, params.name)),
  http.put<{ name: string }, ClusterRole['spec']>('/api/clusterroles/:name', async ({ params, request }) => {
    const spec = await request.json();
    return answer(`clusterroles/${params.name}`, spec, () => {
      const role = clusterRoleOf(params.name, [...spec.rules]);
      standing.clusterRoles = withOne(standing.clusterRoles, role);
      return role;
    });
  }),
  http.put<{ name: string }, ClusterRoleBinding['spec']>('/api/clusterrolebindings/:name', async ({ params, request }) => {
    const spec = await request.json();
    return answer(`clusterrolebindings/${params.name}`, spec, () => {
      const binding = clusterBindingOf(params.name, spec.roleRef.name, spec.subjects);
      standing.clusterBindings = withOne(standing.clusterBindings, binding);
      return binding;
    });
  }),
];

/**
 * The handlers of what the page's actions read and write, ahead of `reads`: the access review, which refuses the write of each plural of
 * `no`; the users; and each role and binding, read as the writes left it. A write is kept, or refused in the words `refused`.
 */
export const acts = ({ no = [], refused: words }: { no?: readonly string[]; refused?: string } = {}) => {
  const answer: Answer = (at, body, keep) => {
    if (words !== undefined) return HttpResponse.json(refusal(403, words, 'Escalates'), { status: 403 });
    written.push({ at, body });
    return HttpResponse.json(keep());
  };
  return [
    http.post('/api/selfsubjectaccessreviews', async ({ request }) => {
      const { spec } = (await request.json()) as { spec: SelfSubjectAccessReviewSpec };
      const decisions = spec.resourceAttributes.map(({ resource }) => ({
        allowed: !no.includes(resource),
        reason: no.includes(resource) ? 'NoRole' : 'RoleGrants',
        roles: [],
        incomplete: false,
      }));
      const userInfo = { username: 'ann', groups: ['system:authenticated'] };
      return HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'SelfSubjectAccessReview', spec, status: { userInfo, decisions } });
    }),
    http.get('/api/users', () =>
      HttpResponse.json(
        listed(
          'User',
          ['kim', 'lee', 'owner', 'sam'].map(
            (name) => ({ apiVersion: 'nemia/v1', kind: 'User', metadata: meta(name), status: { tokens: [], roles: [] } }) satisfies User,
          ),
        ),
      ),
    ),
    http.get(`/api/namespaces/${FACTORY}/roles`, () => HttpResponse.json(listed('Role', standing.roles))),
    http.get(`/api/namespaces/${FACTORY}/rolebindings`, () => HttpResponse.json(listed('RoleBinding', standing.bindings))),
    http.get(`/api/namespaces/${FACTORY}/roles/:name`, ({ params }) => named(standing.roles, params.name)),
    http.get(`/api/namespaces/${FACTORY}/rolebindings/:name`, ({ params }) => named(standing.bindings, params.name)),
    ...storeActs(answer),
    http.put<{ name: string }, Role['spec']>(`/api/namespaces/${FACTORY}/roles/:name`, async ({ params, request }) => {
      const spec = await request.json();
      return answer(`roles/${params.name}`, spec, () => {
        const role = roleOf(params.name, [...spec.rules]);
        standing.roles = withOne(standing.roles, role);
        return role;
      });
    }),
    http.put<{ name: string }, RoleBinding['spec']>(`/api/namespaces/${FACTORY}/rolebindings/:name`, async ({ params, request }) => {
      const spec = await request.json();
      return answer(`rolebindings/${params.name}`, spec, () => {
        const binding = bindingOf(params.name, spec.roleRef.name, spec.subjects, spec.roleRef.kind);
        standing.bindings = withOne(standing.bindings, binding);
        return binding;
      });
    }),
  ];
};

/** What the api says of a write the caller's own roles do not cover. */
export const ESCALATES = 'You may grant only what you hold: ask someone who holds signer, or have it bound to you first.';
