/**
 * The programs over access control a caller asks of the api: list and read the four kinds as objects' `Role`, `ClusterRole`,
 * `RoleBinding` and `ClusterRoleBinding`; write one whole and remove one, the person's alone (`Forbidden`, `person-only`, for an agent's
 * session). A Role and a RoleBinding are in a factory's namespace; the other two are store-wide. Nemia's built-in ClusterRoles (`view`,
 * `edit`, `admin`, `system:discovery`) and ClusterRoleBindings (`system:owner`, `system:discovery`) (`builtin.ts`) are
 * read-only: writing or removing one is `Invalid`.
 */
import { Effect } from 'effect';
import {
  API_VERSION,
  OWNER_USER,
  type ClusterRole,
  type ClusterRoleBinding,
  type ClusterRoleBindingSpec,
  type Role,
  type RoleBinding,
  type RoleBindingSpec,
  type RoleSpec,
  type RoleStatus,
} from 'objects';
import { Forbidden, Invalid, Missing } from '../refusal/refusal.ts';
import type { ProposalCaller } from '../caller/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { atRevisions, type AtRevisions } from '../object/listed.verb.ts';
import type { WatchedKind } from '../list-watch/index.ts';
import { BUILTIN_ROLE_NAMES, DISCOVERY_NAME, OWNER_BINDING_NAME, builtinClusterRoleBindings, builtinClusterRoles } from './builtin.ts';
import { RoleDoor, type RoleCollection, type RoleDoorShape, type RoleRecord } from './role.store.ts';

/** The refusal of an agent's session writing access control. */
const personOnly = (what: string, name: string) =>
  new Forbidden({
    reason: 'person-only',
    message: `the person writes access, never an agent: ask them to write the ${what} ${name}.`,
  });

/** When Nemia's built-in roles are said to have been made: the epoch, since they are code and no record. */
const BUILTIN_SINCE = new Date(0).toISOString();

/** What one kind needs to be served: where its records are, how one reads as an object, and what it is called. */
type Serving<Spec, Obj> = {
  readonly kind: WatchedKind;
  readonly what: string;
  readonly namespaced: boolean;
  readonly collection: (door: RoleDoorShape) => RoleCollection<Spec>;
  readonly object: (record: RoleRecord<Spec>, at: AtRevisions) => Obj;
  readonly builtins?: (at: AtRevisions) => readonly Obj[];
  readonly builtinNames?: readonly string[];
};

/** The four verbs of one kind. */
function verbsOf<Spec, Obj extends { readonly metadata: { readonly name: string } }>(serving: Serving<Spec, Obj>) {
  const where = (namespace: string | null, name: string) =>
    serving.namespaced
      ? `/api/namespaces/${namespace}/${serving.kind.toLowerCase()}s/${name}`
      : `/api/${serving.kind.toLowerCase()}s/${name}`;
  const at = Effect.flatMap(StoreRoot, (home) => atRevisions(serving.kind, home));
  const builtinNamed = (name: string) => serving.builtinNames?.includes(name) === true;
  return {
    list: (namespace: string | null) =>
      Effect.gen(function* () {
        const revisions = yield* at;
        const records = yield* serving.collection(yield* RoleDoor).list(namespace);
        return [...(serving.builtins?.(revisions) ?? []), ...records.map((record) => serving.object(record, revisions))];
      }),
    get: (namespace: string | null, name: string) =>
      Effect.gen(function* () {
        const revisions = yield* at;
        const builtin = serving.builtins?.(revisions).find((object) => object.metadata.name === name);
        if (builtin !== undefined) return builtin;
        const record = yield* serving.collection(yield* RoleDoor).read(namespace, name);
        if (record === undefined)
          return yield* Effect.fail(
            new Missing({
              message: `there is no ${serving.what} ${name}${serving.namespaced ? ` in ${namespace}` : ''}: write one with a PUT of ${where(namespace, name)}.`,
            }),
          );
        return serving.object(record, revisions);
      }),
    put: (caller: ProposalCaller, namespace: string | null, name: string, spec: Spec) =>
      Effect.gen(function* () {
        if (caller.kind !== 'user' || caller.name !== OWNER_USER) return yield* Effect.fail(personOnly(serving.what, name));
        if (builtinNamed(name))
          return yield* Effect.fail(
            new Invalid({
              message: `${name} is one of Nemia's built-in roles, served read-only: write a ${serving.what} of another name and bind that. Nothing was written.`,
            }),
          );
        const written = yield* serving.collection(yield* RoleDoor).write({
          namespace,
          name,
          since: new Date().toISOString(),
          spec,
          origin: 'user',
        });
        return serving.object(written, yield* at);
      }),
    remove: (caller: ProposalCaller, namespace: string | null, name: string) =>
      Effect.gen(function* () {
        if (caller.kind !== 'user' || caller.name !== OWNER_USER) return yield* Effect.fail(personOnly(serving.what, name));
        if (builtinNamed(name))
          return yield* Effect.fail(
            new Invalid({
              message: `${name} is one of Nemia's built-in roles and cannot be removed: bind another ${serving.what} instead.`,
            }),
          );
        const door = serving.collection(yield* RoleDoor);
        const record = yield* door.read(namespace, name);
        if (record === undefined)
          return yield* Effect.fail(
            new Missing({ message: `there is no ${serving.what} ${name}${serving.namespaced ? ` in ${namespace}` : ''} to remove.` }),
          );
        const revisions = yield* at;
        yield* door.remove(namespace, name, 'user');
        return serving.object(record, revisions);
      }),
  };
}

/** The status an object of a record serves: who wrote it, and the factory that keeps a template's store-wide object. */
const statusOf = (record: { readonly origin?: 'template' | 'user'; readonly factory?: string }) =>
  ({ origin: record.origin ?? 'user', ...(record.factory === undefined ? {} : { factory: record.factory }) }) satisfies RoleStatus;

const meta = (record: { readonly namespace: string | null; readonly name: string; readonly since: string }, at: AtRevisions) => ({
  name: record.name,
  ...(record.namespace === null ? {} : { namespace: record.namespace }),
  creationTimestamp: record.since,
  resourceVersion: at.stamp(record.namespace ?? undefined, record.name),
});

const roles = verbsOf<RoleSpec, Role>({
  kind: 'Role',
  what: 'role',
  namespaced: true,
  collection: (door) => door.roles,
  object: (record, at) => ({
    apiVersion: API_VERSION,
    kind: 'Role',
    metadata: meta(record, at),
    spec: record.spec,
    status: statusOf(record),
  }),
});

const clusterRoles = verbsOf<RoleSpec, ClusterRole>({
  kind: 'ClusterRole',
  what: 'cluster role',
  namespaced: false,
  collection: (door) => door.clusterRoles,
  builtinNames: [...BUILTIN_ROLE_NAMES, DISCOVERY_NAME],
  object: (record, at) => ({
    apiVersion: API_VERSION,
    kind: 'ClusterRole',
    metadata: meta(record, at),
    spec: record.spec,
    status: { origin: record.origin ?? 'user' },
  }),
  builtins: (at) =>
    builtinClusterRoles(BUILTIN_SINCE).map((role) => ({
      ...role,
      metadata: { ...role.metadata, resourceVersion: at.stamp(undefined, role.metadata.name) },
    })),
});

const bindings = verbsOf<RoleBindingSpec, RoleBinding>({
  kind: 'RoleBinding',
  what: 'role binding',
  namespaced: true,
  collection: (door) => door.bindings,
  object: (record, at) => ({
    apiVersion: API_VERSION,
    kind: 'RoleBinding',
    metadata: meta(record, at),
    spec: record.spec,
    status: statusOf(record),
  }),
});

const clusterBindings = verbsOf<ClusterRoleBindingSpec, ClusterRoleBinding>({
  kind: 'ClusterRoleBinding',
  what: 'cluster role binding',
  namespaced: false,
  collection: (door) => door.clusterBindings,
  builtinNames: [DISCOVERY_NAME, OWNER_BINDING_NAME],
  object: (record, at) => ({
    apiVersion: API_VERSION,
    kind: 'ClusterRoleBinding',
    metadata: meta(record, at),
    spec: record.spec,
    status: statusOf(record),
  }),
  builtins: (at) =>
    builtinClusterRoleBindings(BUILTIN_SINCE).map((binding) => ({
      ...binding,
      spec: { roleRef: { ...binding.spec.roleRef }, subjects: binding.spec.subjects.map((s) => ({ ...s })) },
      metadata: { ...binding.metadata, resourceVersion: at.stamp(undefined, binding.metadata.name) },
    })),
});

/**
 * The roles of `factory`.
 * @param factory The factory whose namespace holds the object.
 */
export const rolesList = (factory: string) => roles.list(factory);

/**
 * `name`'s role in `factory`; `Missing` where the person wrote none.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 */
export const roleGet = (factory: string, name: string) => roles.get(factory, name);

/**
 * The role `name` of `factory` written whole by `caller`, the person: the object written.
 * @param caller Who asks: only the person writes.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 */
export const rolePut = (caller: ProposalCaller, factory: string, name: string, spec: RoleSpec) => roles.put(caller, factory, name, spec);

/**
 * The role `name` of `factory` removed by `caller`, the person: the object removed.
 * @param caller Who asks: only the person writes.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 */
export const roleRemove = (caller: ProposalCaller, factory: string, name: string) => roles.remove(caller, factory, name);

/** The store-wide roles, by name, Nemia's built-in view, edit and admin among the rest. */
export const clusterRolesList = clusterRoles.list(null);

/**
 * The store-wide role `name`, built in or written.
 * @param name The object's name.
 */
export const clusterRoleGet = (name: string) => clusterRoles.get(null, name);

/**
 * The store-wide role `name` written whole by `caller`, the person; a built-in name is refused.
 * @param caller Who asks: only the person writes.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 */
export const clusterRolePut = (caller: ProposalCaller, name: string, spec: RoleSpec) => clusterRoles.put(caller, null, name, spec);

/**
 * The store-wide role `name` removed by `caller`, the person; a built-in name is refused.
 * @param caller Who asks: only the person writes.
 * @param name The object's name.
 */
export const clusterRoleRemove = (caller: ProposalCaller, name: string) => clusterRoles.remove(caller, null, name);

/**
 * The role bindings of `factory`.
 * @param factory The factory whose namespace holds the object.
 */
export const roleBindingsList = (factory: string) => bindings.list(factory);

/**
 * `name`'s role binding in `factory`; `Missing` where the person wrote none.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 */
export const roleBindingGet = (factory: string, name: string) => bindings.get(factory, name);

/**
 * The role binding `name` of `factory` written whole by `caller`, the person.
 * @param caller Who asks: only the person writes.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 */
export const roleBindingPut = (caller: ProposalCaller, factory: string, name: string, spec: RoleBindingSpec) =>
  bindings.put(caller, factory, name, spec);

/**
 * The role binding `name` of `factory` removed by `caller`, the person.
 * @param caller Who asks: only the person writes.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 */
export const roleBindingRemove = (caller: ProposalCaller, factory: string, name: string) => bindings.remove(caller, factory, name);

/** The store-wide role bindings. */
export const clusterRoleBindingsList = clusterBindings.list(null);

/**
 * The store-wide role binding `name`.
 * @param name The object's name.
 */
export const clusterRoleBindingGet = (name: string) => clusterBindings.get(null, name);

/**
 * The store-wide role binding `name` written whole by `caller`, the person.
 * @param caller Who asks: only the person writes.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 */
export const clusterRoleBindingPut = (caller: ProposalCaller, name: string, spec: ClusterRoleBindingSpec) =>
  clusterBindings.put(caller, null, name, spec);

/**
 * The store-wide role binding `name` removed by `caller`, the person.
 * @param caller Who asks: only the person writes.
 * @param name The object's name.
 */
export const clusterRoleBindingRemove = (caller: ProposalCaller, name: string) => clusterBindings.remove(caller, null, name);

/**
 * A binding that names an agent: the factory it is in (null for a ClusterRoleBinding), its name, the role it gives and when it was made.
 */
export type NamingBinding = {
  readonly factory: string | null;
  readonly name: string;
  readonly role: string;
  readonly since: string;
};

/**
 * Every binding that names the agent `agent` as `grantOf` holds her, the factory's first, in order of the factory and the name: a subject
 * that names a namespace of its own counts only in the binding of that namespace.
 * @param agent The agent's name.
 */
export const bindingsNaming = (agent: string) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const names = (subjects: readonly { readonly kind: string; readonly name: string; readonly namespace?: string }[], at: string | null) =>
      subjects.some(
        (subject) => subject.kind === 'Agent' && subject.name === agent && (subject.namespace === undefined || subject.namespace === at),
      );
    const factory = (yield* door.bindings.every()).filter((one) => names(one.spec.subjects, one.namespace));
    const store = (yield* door.clusterBindings.every()).filter((one) => names(one.spec.subjects, one.namespace));
    return [...factory, ...store]
      .map((one) => ({ factory: one.namespace, name: one.name, role: one.spec.roleRef.name, since: one.since }) satisfies NamingBinding)
      .sort((a, b) => (a.factory ?? '').localeCompare(b.factory ?? '') || a.name.localeCompare(b.name));
  });
