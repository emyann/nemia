/**
 * The Role door: the one way a program reads and writes access control, a record of the keyspace per object, held where Kubernetes holds
 * them: a factory's roles at `/registry/roles/<factory>/<name>` and role bindings at `/registry/rolebindings/<factory>/<name>`, the
 * store-wide ones at `/registry/clusterroles/<name>` and `/registry/clusterrolebindings/<name>`, each holding when it was written and its
 * spec. An Effect service, `RoleDoor`, its default rooted (`rootedDoor`); a test gives it `roleDoorMemory()` (`memory.store.ts`), the same
 * code over a keyspace in memory. Both are built by `roleDoorOver` over `roleRecords`, so a write is checked one way on both: the names,
 * and the spec as objects' Schemas decode it, a rule naming a resource or verb the api does not serve refused. No record predates the
 * door, so there is nothing to import. Every function here takes the store's root as a required `home: string`.
 */
import fs from 'node:fs';
import { Context, Effect, Result, Schema } from 'effect';
import { ClusterRoleBindingSpec, RoleBindingSpec, RoleSpec } from 'objects';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { factoryNameRefusal } from '../factory/factory.ts';
import { agentNameRefusal } from '../agents/agents.ts';
import { keyspaceAt, keyspaceFile, type Keyspace } from '../keyspace/keyspace.store.ts';
import { firstRefusal } from '../record/record.store.ts';
import { Conflict, Invalid, type Refusal } from '../refusal/refusal.ts';

/** The prefixes of the keyspace that hold the bindings, a factory's and the store's: what a reader of who is bound wakes on. */
export const BINDINGS_PREFIXES = ['/registry/rolebindings/', '/registry/clusterrolebindings/'] as const;

/**
 * One object of access control as the store keeps it: its namespace (null where store-wide), its name, when it was written, its spec,
 * who wrote it (`user`, the person, where absent; or `template`, kept from a factory's tree), and for a template's ClusterRoleBinding
 * the factory that keeps it.
 */
export type RoleRecord<Spec> = {
  readonly namespace: string | null;
  readonly name: string;
  readonly since: string;
  readonly spec: Spec;
  readonly origin?: 'template' | 'user';
  readonly factory?: string;
};

/**
 * One collection of the door: a namespace's (or every, for a store-wide kind) records listed, the template's own in every namespace
 * (`templated`), every record in every namespace (`every`), one read, written whole, removed.
 */
export type RoleCollection<Spec> = {
  readonly list: (namespace: string | null) => Effect.Effect<readonly RoleRecord<Spec>[], Refusal>;
  readonly templated: () => Effect.Effect<readonly RoleRecord<Spec>[], Refusal>;
  readonly every: () => Effect.Effect<readonly RoleRecord<Spec>[], Refusal>;
  readonly read: (namespace: string | null, name: string) => Effect.Effect<RoleRecord<Spec> | undefined, Refusal>;
  readonly write: (record: RoleRecord<Spec>) => Effect.Effect<RoleRecord<Spec>, Refusal>;
  readonly remove: (namespace: string | null, name: string, origin?: RoleRecord<Spec>['origin']) => Effect.Effect<boolean, Refusal>;
};

/** The Role door's shape: the four collections. */
export type RoleDoorShape = {
  readonly roles: RoleCollection<RoleSpec>;
  readonly clusterRoles: RoleCollection<RoleSpec>;
  readonly bindings: RoleCollection<RoleBindingSpec>;
  readonly clusterBindings: RoleCollection<ClusterRoleBindingSpec>;
};

/** Each collection: where it is kept, whether a namespace holds it, the Schema of its spec and what it is called in a refusal. */
const COLLECTIONS = {
  roles: { prefix: '/registry/roles/', namespaced: true, schema: RoleSpec, what: 'role' },
  clusterRoles: { prefix: '/registry/clusterroles/', namespaced: false, schema: RoleSpec, what: 'cluster role' },
  bindings: { prefix: '/registry/rolebindings/', namespaced: true, schema: RoleBindingSpec, what: 'role binding' },
  clusterBindings: {
    prefix: '/registry/clusterrolebindings/',
    namespaced: false,
    schema: ClusterRoleBindingSpec,
    what: 'cluster role binding',
  },
} as const;

/** Each name refused (`Invalid`) where it is no factory's or no object's; what both layers check before they touch a record. */
function named(namespace: string | null, name: string) {
  const bad = (namespace === null ? undefined : factoryNameRefusal(namespace)) ?? agentNameRefusal(name);
  if (bad !== undefined) throw new Invalid({ message: bad });
}

/** A write raced by another between its read and its write, as a refusal. */
const raced = (err: { readonly key: string }) =>
  new Conflict({ message: `${err.key} was written by another while it was written here: run again.` }) satisfies Refusal as Refusal;

/** The refusal of a person's write or removal over a record the template keeps: its file in the tree is where it changes. */
const keptByTemplate = (what: string, name: string, namespace: string | null) =>
  new Conflict({
    message: `the ${what} ${name}${namespace === null ? '' : ` of ${namespace}`} is kept by the factory's template, which writes it from the factory's tree on each pass: change its file under roles/, rolebindings/ or clusterrolebindings/ in the tree, and the next pass applies it. Nothing was written.`,
  }) satisfies Refusal as Refusal;

/**
 * The collection `over` makes of `door`'s, each write's spec checked by its Schema before it is written, and a person's write or removal
 * over a record the template keeps refused (`Conflict`): the one gate the api's PUT and DELETE and an approved proposal's apply all pass.
 */
const checkedCollection = <Spec>(collection: RoleCollection<Spec>, schema: Schema.Top, what: string) =>
  ({
    ...collection,
    write: (record) =>
      Effect.gen(function* () {
        yield* checked(schema, () => `the ${what} ${record.name}`)(record.spec);
        if (record.origin !== 'template') {
          const there = yield* collection.read(record.namespace, record.name);
          if (there?.origin === 'template') return yield* Effect.fail(keptByTemplate(what, record.name, record.namespace));
        }
        return yield* collection.write(record);
      }),
    remove: (namespace, name, origin) =>
      Effect.gen(function* () {
        if (origin !== 'template') {
          const there = yield* collection.read(namespace, name);
          if (there?.origin === 'template') return yield* Effect.fail(keptByTemplate(what, name, namespace));
        }
        return yield* collection.remove(namespace, name, origin);
      }),
  }) satisfies RoleCollection<Spec>;

/**
 * The door over `door`: each write's spec checked by its Schema.
 * @param door The four collections as the door's shape, read and written through.
 */
export function roleDoorOver(door: RoleDoorShape) {
  return {
    roles: checkedCollection(door.roles, COLLECTIONS.roles.schema, COLLECTIONS.roles.what),
    clusterRoles: checkedCollection(door.clusterRoles, COLLECTIONS.clusterRoles.schema, COLLECTIONS.clusterRoles.what),
    bindings: checkedCollection(door.bindings, COLLECTIONS.bindings.schema, COLLECTIONS.bindings.what),
    clusterBindings: checkedCollection(door.clusterBindings, COLLECTIONS.clusterBindings.schema, COLLECTIONS.clusterBindings.what),
  } satisfies RoleDoorShape;
}

/** The record `text` holds, or why it is none, naming the key and the fix. */
function recordIn<Spec>(text: string, key: string, namespace: string | null, name: string, schema: Schema.Top) {
  const file = Schema.Struct({
    since: Schema.String,
    spec: schema as Schema.Codec<unknown>,
    origin: Schema.optionalKey(Schema.Literals(['template', 'user'] as const)),
    factory: Schema.optionalKey(Schema.String),
  });
  const fix = 'write it again with a PUT of its path in the api';
  const json = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(text);
  if (Result.isFailure(json)) throw new Invalid({ message: `the record ${key} is not JSON: ${fix}.` });
  const read = Schema.decodeUnknownResult(file)(json.success);
  if (Result.isFailure(read)) {
    const { path: at, words } = firstRefusal(file, json.success);
    throw new Invalid({ message: `the record ${key}: ${at.length ? `its ${at.join('.')} ` : ''}${words}: ${fix}.` });
  }
  const { since, spec, origin, factory } = read.success;
  return {
    namespace,
    name,
    since,
    spec: spec as Spec,
    origin: origin ?? 'user',
    ...(factory === undefined ? {} : { factory }),
  } satisfies RoleRecord<Spec>;
}

/** The records the collection kept under `entry` holds, in every namespace: the template's own alone where `only` says `template`. */
function recordsIn<Spec>(
  held: Effect.Effect<Keyspace | undefined, Refusal>,
  entry: { readonly prefix: string; readonly namespaced: boolean; readonly schema: Schema.Top },
  only: 'template' | undefined,
) {
  return Effect.gen(function* () {
    const keyspace = yield* held;
    if (keyspace === undefined) return [];
    const { records } = yield* keyspace.list(entry.prefix);
    const out: RoleRecord<Spec>[] = [];
    for (const record of records) {
      const rest = record.key.slice(entry.prefix.length);
      const slash = entry.namespaced ? rest.indexOf('/') : -1;
      if (entry.namespaced && slash < 0) continue;
      const namespace = entry.namespaced ? rest.slice(0, slash) : null;
      const name = entry.namespaced ? rest.slice(slash + 1) : rest;
      const read = yield* fromThrow(() => recordIn<Spec>(record.value, record.key, namespace, name, entry.schema));
      if (only === undefined || read.origin === only) out.push(read);
    }
    return out;
  });
}

/** The collection kept under `prefix`, as the door's shape; a read asks `held`, and answers none where it answers no keyspace. */
function collectionOf<Spec>(
  open: Effect.Effect<Keyspace, Refusal>,
  held: Effect.Effect<Keyspace | undefined, Refusal>,
  entry: { readonly prefix: string; readonly namespaced: boolean; readonly schema: Schema.Top },
) {
  const under = (namespace: string | null) => (entry.namespaced ? `${entry.prefix}${namespace ?? ''}/` : entry.prefix);
  const keyOf = (namespace: string | null, name: string) => `${under(namespace)}${name}`;
  return {
    list: (namespace) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(namespace, 'any'));
        const keyspace = yield* held;
        if (keyspace === undefined) return [];
        const { records } = yield* keyspace.list(under(namespace));
        const out: RoleRecord<Spec>[] = [];
        for (const record of records) {
          const name = record.key.slice(under(namespace).length);
          out.push(yield* fromThrow(() => recordIn<Spec>(record.value, record.key, namespace, name, entry.schema)));
        }
        return out;
      }),
    templated: () => recordsIn<Spec>(held, entry, 'template'),
    every: () => recordsIn<Spec>(held, entry, undefined),
    read: (namespace, name) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(namespace, name));
        const keyspace = yield* held;
        const record = keyspace === undefined ? undefined : yield* keyspace.get(keyOf(namespace, name));
        return record === undefined
          ? undefined
          : yield* fromThrow(() => recordIn<Spec>(record.value, record.key, namespace, name, entry.schema));
      }),
    write: (record) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(record.namespace, record.name));
        const keyspace = yield* open;
        const key = keyOf(record.namespace, record.name);
        const value = JSON.stringify({
          since: record.since,
          spec: record.spec,
          ...(record.origin === 'template' ? { origin: record.origin } : {}),
          ...(record.factory === undefined ? {} : { factory: record.factory }),
        });
        yield* keyspace
          .within((tx) =>
            Effect.flatMap(tx.get(key), (there) =>
              tx.write(key, { verb: there === undefined ? 'create' : 'update', expected: null, value }),
            ),
          )
          .pipe(Effect.mapError(raced));
        return record;
      }),
    remove: (namespace, name) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(namespace, name));
        const keyspace = yield* held;
        if (keyspace === undefined) return false;
        const key = keyOf(namespace, name);
        return yield* keyspace
          .within((tx) =>
            Effect.flatMap(tx.get(key), (there) =>
              there === undefined ? Effect.succeed(false) : Effect.as(tx.write(key, { verb: 'delete', expected: null, value: '' }), true),
            ),
          )
          .pipe(Effect.mapError(raced));
      }),
  } satisfies RoleCollection<Spec>;
}

/**
 * The four collections of the keyspace `open` opens when a method runs, as the door's shape. A read asks `held`, and answers none where it
 * answers no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the records are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 */
export function roleRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  return {
    roles: collectionOf<RoleSpec>(open, held, COLLECTIONS.roles),
    clusterRoles: collectionOf<RoleSpec>(open, held, COLLECTIONS.clusterRoles),
    bindings: collectionOf<RoleBindingSpec>(open, held, COLLECTIONS.bindings),
    clusterBindings: collectionOf<ClusterRoleBindingSpec>(open, held, COLLECTIONS.clusterBindings),
  } satisfies RoleDoorShape;
}

/**
 * The keyspace of the store `home`, made where it is none, and the one a read reads, none where the store has no keyspace file yet.
 * @param home The store's root folder.
 */
export const rootedKeyspace = (home: string) => {
  const open = keyspaceAt(keyspaceFile(home));
  const held = Effect.suspend(() => (fs.existsSync(keyspaceFile(home)) ? open : Effect.succeed(undefined))) satisfies Effect.Effect<
    Keyspace | undefined,
    Refusal
  >;
  return { open, held };
};

/** The Role door, as the service a program yields: rooted, refused `Invalid` where the program was given no store root. */
export const RoleDoor = Context.Reference<RoleDoorShape>('agent-orchestrator/RoleDoor', {
  defaultValue: () =>
    rootedDoor((root) => {
      const { open, held } = rootedKeyspace(root);
      return roleDoorOver(roleRecords(open, held));
    }, 'Role door'),
});
