/**
 * The Role door: the one way a program reads and writes access control, a row per object in the tables of the keyspace: a factory's roles
 * in `roles` and role bindings in `role_bindings`, the store-wide ones in `cluster_roles` and `cluster_role_bindings`, each holding when
 * it was written and its spec as the row's `doc`, written by the keyspace's one shared write (a watch of the kind replays it from the
 * change log). A binding's subjects are rows of `binding_subjects`, written with it in one transaction, so who a binding names is read
 * through the subject index (`naming`) and no binding that names no one of the kind is read. An Effect service, `RoleDoor`, its default
 * rooted (`rootedDoor`); a test gives it `roleDoorMemory()` (`memory.store.ts`), the same code over a keyspace in memory. Both are built by
 * `roleDoorOver` over `roleRecords`, so a write is checked one way on both: the names, and the spec as objects' Schemas decode it, a rule
 * naming a resource or verb the api does not serve refused; `check` makes the write's refusals and writes nothing.
 * Every function here takes the store's root as a required `home: string`.
 */
import { Context, Effect, Result, Schema } from 'effect';
import { ClusterRoleBindingSpec, RoleBindingSpec, RoleSpec, type RoleSubject } from 'objects';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { factoryNameRefusal } from '../factory/factory.ts';
import { agentNameRefusal } from '../agents/agents.ts';
import { BINDINGS_NAMING_SQL } from '../keyspace/access-tables.store.ts';
import { keyspaceAt, keyspaceFile, type KeyTxn, type Keyspace } from '../keyspace/keyspace.store.ts';
import { tableKeyOf, type AccessTable } from '../keyspace/index.ts';
import { firstRefusal } from '../record/record.store.ts';
import { Conflict, Invalid, type Refusal } from '../refusal/refusal.ts';

/** The keys the bindings are announced under when written, a factory's and the store's: what a reader of who is bound wakes on. */
export const BINDINGS_PREFIXES = ['/registry/role_bindings/', '/registry/cluster_role_bindings/'] as const;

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
  /** Every refusal `write` makes, and nothing written: the record as `write` would keep it. */
  readonly check: (record: RoleRecord<Spec>) => Effect.Effect<RoleRecord<Spec>, Refusal>;
  readonly remove: (namespace: string | null, name: string, origin?: RoleRecord<Spec>['origin']) => Effect.Effect<boolean, Refusal>;
};

/** The bindings that name a subject: a factory's and the store's, each by namespace and name. */
type BindingsNaming = {
  readonly bindings: readonly RoleRecord<RoleBindingSpec>[];
  readonly clusterBindings: readonly RoleRecord<ClusterRoleBindingSpec>[];
};

/** The Role door's shape: the four collections, and the subjects the bindings name. */
export type RoleDoorShape = {
  readonly roles: RoleCollection<RoleSpec>;
  readonly clusterRoles: RoleCollection<RoleSpec>;
  readonly bindings: RoleCollection<RoleBindingSpec>;
  readonly clusterBindings: RoleCollection<ClusterRoleBindingSpec>;
  readonly subjects: {
    /** The bindings (of factories and store-wide) naming a subject of `kind`: the one called `name`, or any where `name` is null. */
    readonly naming: (kind: RoleSubject['kind'], name: string | null) => Effect.Effect<BindingsNaming, Refusal>;
  };
};

/** Each collection: its table, whether a namespace holds it, the Schema of its spec and its kind. */
const COLLECTIONS = {
  roles: { table: 'roles', namespaced: true, schema: RoleSpec, kind: 'Role' },
  clusterRoles: { table: 'cluster_roles', namespaced: false, schema: RoleSpec, kind: 'ClusterRole' },
  bindings: { table: 'role_bindings', namespaced: true, schema: RoleBindingSpec, kind: 'RoleBinding' },
  clusterBindings: {
    table: 'cluster_role_bindings',
    namespaced: false,
    schema: ClusterRoleBindingSpec,
    kind: 'ClusterRoleBinding',
  },
} as const satisfies Record<string, { table: AccessTable; namespaced: boolean; schema: Schema.Top; kind: RoleKind }>;

/** A kind the door's collections serve. */
export type RoleKind = 'Role' | 'ClusterRole' | 'RoleBinding' | 'ClusterRoleBinding';

/** What each kind is called in a refusal's words. */
export const ROLE_WHAT = {
  Role: 'role',
  ClusterRole: 'cluster role',
  RoleBinding: 'role binding',
  ClusterRoleBinding: 'cluster role binding',
} as const satisfies Record<RoleKind, string>;

/** Each name refused (`Invalid`) where it is no factory's or no object's; what both layers check before they touch a record. */
function named(kind: RoleKind, namespace: string | null, name: string) {
  const badNamespace = namespace === null ? undefined : factoryNameRefusal(namespace);
  const bad = badNamespace ?? agentNameRefusal(name);
  if (bad !== undefined)
    throw new Invalid({
      message: bad,
      details: {
        kind,
        name,
        causes: [{ reason: 'FieldValueInvalid', field: badNamespace === undefined ? 'metadata.name' : 'metadata.namespace' }],
      },
    });
}

/** A write raced by another between its read and its write, as a refusal. */
const raced = (kind: RoleKind, name: string) => (err: { readonly key: string }) =>
  new Conflict({
    message: `${err.key} was written by another while it was written here: run again.`,
    details: { kind, name },
  }) satisfies Refusal as Refusal;

/** The refusal of a person's write or removal over a record the template keeps: its file in the tree is where it changes. */
const keptByTemplate = (kind: RoleKind, name: string, namespace: string | null) =>
  new Conflict({
    message: `the ${ROLE_WHAT[kind]} ${name}${namespace === null ? '' : ` of ${namespace}`} is kept by the factory's template, which writes it from the factory's tree on each pass: change its file under roles/, rolebindings/ or clusterrolebindings/ in the tree, and the next pass applies it. Nothing was written.`,
    details: { kind, name, causes: [{ reason: 'FieldValueInvalid', field: 'status.origin' }] },
  }) satisfies Refusal as Refusal;

/**
 * The collection `over` makes of `door`'s, each write's spec checked by its Schema before it is written, and a person's write or removal
 * over a record the template keeps refused (`Conflict`); `check` makes those refusals and writes nothing:
 * the one gate the api's PUT and DELETE and an approved proposal's apply all pass.
 */
const checkedCollection = <Spec>(collection: RoleCollection<Spec>, schema: Schema.Top, kind: RoleKind) => {
  const check: RoleCollection<Spec>['check'] = (record) =>
    Effect.gen(function* () {
      yield* checked(schema, () => ({ words: `the ${ROLE_WHAT[kind]} ${record.name}`, kind, name: record.name }))(record.spec);
      if (record.origin !== 'template') {
        const there = yield* collection.read(record.namespace, record.name);
        if (there?.origin === 'template') return yield* Effect.fail(keptByTemplate(kind, record.name, record.namespace));
      }
      return yield* collection.check(record);
    });
  return {
    ...collection,
    check,
    write: (record) => Effect.flatMap(check(record), collection.write),
    remove: (namespace, name, origin) =>
      Effect.gen(function* () {
        if (origin !== 'template') {
          const there = yield* collection.read(namespace, name);
          if (there?.origin === 'template') return yield* Effect.fail(keptByTemplate(kind, name, namespace));
        }
        return yield* collection.remove(namespace, name, origin);
      }),
  } satisfies RoleCollection<Spec>;
};

/**
 * The door over `door`: each write's spec checked by its Schema.
 * @param door The four collections as the door's shape, read and written through.
 */
export function roleDoorOver(door: RoleDoorShape) {
  return {
    roles: checkedCollection(door.roles, COLLECTIONS.roles.schema, COLLECTIONS.roles.kind),
    clusterRoles: checkedCollection(door.clusterRoles, COLLECTIONS.clusterRoles.schema, COLLECTIONS.clusterRoles.kind),
    bindings: checkedCollection(door.bindings, COLLECTIONS.bindings.schema, COLLECTIONS.bindings.kind),
    clusterBindings: checkedCollection(door.clusterBindings, COLLECTIONS.clusterBindings.schema, COLLECTIONS.clusterBindings.kind),
    subjects: door.subjects,
  } satisfies RoleDoorShape;
}

/** The record `text` holds, or why it is none, naming the key and the fix. */
function recordIn<Spec>(kind: RoleKind, text: string, key: string, namespace: string | null, name: string, schema: Schema.Top) {
  const file = Schema.Struct({
    since: Schema.String,
    spec: schema as Schema.Codec<unknown>,
    origin: Schema.optionalKey(Schema.Literals(['template', 'user'] as const)),
    factory: Schema.optionalKey(Schema.String),
  });
  const fix = 'write it again with a PUT of its path in the api';
  const json = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(text);
  if (Result.isFailure(json))
    throw new Invalid({
      message: `the record ${key} is not JSON: ${fix}.`,
      details: { kind, name, causes: [{ reason: 'FieldValueInvalid', field: 'doc' }] },
    });
  const read = Schema.decodeUnknownResult(file)(json.success);
  if (Result.isFailure(read)) {
    const { path: at, words } = firstRefusal(file, json.success);
    throw new Invalid({
      message: `the record ${key}: ${at.length ? `its ${at.join('.')} ` : ''}${words}: ${fix}.`,
      details: { kind, name, causes: [{ reason: 'FieldValueInvalid', field: at.length ? at.join('.') : 'doc' }] },
    });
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

/** A row of a table of access control as a read selects it. */
type AccessRow = { readonly namespace: string; readonly name: string; readonly doc: string };

/** One collection's entry: its table, whether a namespace holds it, and the Schema of its spec. */
type Entry = { readonly table: AccessTable; readonly namespaced: boolean; readonly schema: Schema.Top; readonly kind: RoleKind };

/** The record a row holds, in the namespace the collection says (none where store-wide). */
const recordOf = <Spec>(entry: Entry, row: AccessRow) =>
  fromThrow(() =>
    recordIn<Spec>(
      entry.kind,
      row.doc,
      tableKeyOf(entry.table, row.namespace, row.name),
      entry.namespaced ? row.namespace : null,
      row.name,
      entry.schema,
    ),
  );

/** The rows of `entry`'s table the query `text` selects, as records; none where the store holds no keyspace. */
const recordsOf = <Spec>(
  held: Effect.Effect<Keyspace | undefined, Refusal>,
  entry: Entry,
  text: string,
  params: readonly (string | null)[],
) =>
  Effect.gen(function* () {
    const keyspace = yield* held;
    if (keyspace === undefined) return [];
    const rows = yield* keyspace.rows.all<AccessRow>(text, params);
    const out: RoleRecord<Spec>[] = [];
    for (const row of rows) out.push(yield* recordOf<Spec>(entry, row));
    return out;
  });

/** The columns a binding's row has beside its doc: the role it refers to. */
const roleOf = (spec: unknown) => {
  const ref: unknown = typeof spec === 'object' && spec !== null ? Reflect.get(spec, 'roleRef') : undefined;
  const kind: unknown = typeof ref === 'object' && ref !== null ? Reflect.get(ref, 'kind') : undefined;
  const name: unknown = typeof ref === 'object' && ref !== null ? Reflect.get(ref, 'name') : undefined;
  return { role_kind: typeof kind === 'string' ? kind : null, role_name: typeof name === 'string' ? name : null };
};

/** The collection kept in `entry`'s table, as the door's shape; a read asks `held`, and answers none where it answers no keyspace. */
function collectionOf<Spec>(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal>, entry: Entry) {
  const select = `SELECT namespace, name, doc FROM ${entry.table}`;
  const scope = (namespace: string | null) => (entry.namespaced ? (namespace ?? '') : '');
  const bound = entry.table === 'role_bindings' || entry.table === 'cluster_role_bindings';
  const { kind } = entry;
  const binding = kind === 'RoleBinding' || kind === 'ClusterRoleBinding' ? kind : undefined;
  return {
    list: (namespace) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(kind, namespace, 'any'));
        return yield* recordsOf<Spec>(held, entry, `${select} WHERE namespace = ? ORDER BY name`, [scope(namespace)]);
      }),
    templated: () => recordsOf<Spec>(held, entry, `${select} WHERE origin = 'template' ORDER BY namespace, name`, []),
    every: () => recordsOf<Spec>(held, entry, `${select} ORDER BY namespace, name`, []),
    read: (namespace, name) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(kind, namespace, name));
        const [one] = yield* recordsOf<Spec>(held, entry, `${select} WHERE namespace = ? AND name = ?`, [scope(namespace), name]);
        return one;
      }),
    write: (record) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(kind, record.namespace, record.name));
        const keyspace = yield* open;
        const namespace = scope(record.namespace);
        const doc = JSON.stringify({
          since: record.since,
          spec: record.spec,
          ...(record.origin === 'template' ? { origin: record.origin } : {}),
          ...(record.factory === undefined ? {} : { factory: record.factory }),
        });
        const subjects: readonly RoleSubject[] = bound ? subjectsOf(record.spec) : [];
        yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const there = yield* tx.rows.all(`SELECT 1 AS one FROM ${entry.table} WHERE namespace = ? AND name = ?`, [
                namespace,
                record.name,
              ]);
              yield* tx.put(entry.table, {
                verb: there.length === 0 ? 'create' : 'update',
                namespace,
                name: record.name,
                expected: null,
                columns: { origin: record.origin ?? 'user', ...(bound ? roleOf(record.spec) : {}), doc },
                files: [],
              });
              if (binding !== undefined) yield* subjectsWritten(tx, binding, namespace, record.name, subjects);
            }),
          )
          .pipe(Effect.mapError(raced(kind, record.name)));
        return record;
      }),
    check: (record) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(kind, record.namespace, record.name));
        return record;
      }),
    remove: (namespace, name) =>
      Effect.gen(function* () {
        yield* fromThrow(() => named(kind, namespace, name));
        const keyspace = yield* held;
        if (keyspace === undefined) return false;
        const at = scope(namespace);
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const there = yield* tx.rows.all(`SELECT 1 AS one FROM ${entry.table} WHERE namespace = ? AND name = ?`, [at, name]);
              if (there.length === 0) return false;
              yield* tx.put(entry.table, { verb: 'delete', namespace: at, name, expected: null, columns: {}, files: [] });
              if (binding !== undefined) yield* subjectsWritten(tx, binding, at, name, []);
              return true;
            }),
          )
          .pipe(Effect.mapError(raced(kind, name)));
      }),
  } satisfies RoleCollection<Spec>;
}

/** The subjects a binding's spec names, as the Schema decoded them; none for a spec that carries none. */
const subjectsOf = (spec: unknown) => {
  const subjects: unknown = typeof spec === 'object' && spec !== null ? Reflect.get(spec, 'subjects') : undefined;
  const none: readonly RoleSubject[] = [];
  return Array.isArray(subjects) ? (subjects as readonly RoleSubject[]) : none;
};

/** A binding's subject rows made as `subjects` says, in the transaction `tx` is: the ones there are deleted first. */
const subjectsWritten = (
  tx: KeyTxn,
  binding: 'RoleBinding' | 'ClusterRoleBinding',
  namespace: string,
  name: string,
  subjects: readonly RoleSubject[],
) =>
  Effect.gen(function* () {
    yield* tx.rows.run('DELETE FROM binding_subjects WHERE binding_kind = ? AND namespace = ? AND binding = ?', [binding, namespace, name]);
    for (const [ord, subject] of subjects.entries())
      yield* tx.rows.run(
        'INSERT INTO binding_subjects (binding_kind, namespace, binding, ord, subject_kind, subject_name, subject_namespace, subject_workflow) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          binding,
          namespace,
          name,
          ord,
          subject.kind,
          subject.name,
          'namespace' in subject ? (subject.namespace ?? null) : null,
          'workflow' in subject ? subject.workflow : null,
        ],
      );
  });

/**
 * The four collections of the keyspace `open` opens when a method runs, as the door's shape. A read asks `held`, and answers none where it
 * answers no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the records are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 */
export function roleRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  const naming: RoleDoorShape['subjects']['naming'] = (kind, name) =>
    Effect.gen(function* () {
      const params = name === null ? [kind] : [kind, name];
      const bindings = yield* recordsOf<RoleBindingSpec>(
        held,
        COLLECTIONS.bindings,
        BINDINGS_NAMING_SQL('role_bindings', 'RoleBinding', name !== null),
        params,
      );
      const clusterBindings = yield* recordsOf<ClusterRoleBindingSpec>(
        held,
        COLLECTIONS.clusterBindings,
        BINDINGS_NAMING_SQL('cluster_role_bindings', 'ClusterRoleBinding', name !== null),
        params,
      );
      return { bindings, clusterBindings };
    });
  return {
    roles: collectionOf<RoleSpec>(open, held, COLLECTIONS.roles),
    clusterRoles: collectionOf<RoleSpec>(open, held, COLLECTIONS.clusterRoles),
    bindings: collectionOf<RoleBindingSpec>(open, held, COLLECTIONS.bindings),
    clusterBindings: collectionOf<ClusterRoleBindingSpec>(open, held, COLLECTIONS.clusterBindings),
    subjects: { naming },
  } satisfies RoleDoorShape;
}

/**
 * The keyspace of the store `home`, made where it is none, and the one a read reads, none where the store has no keyspace file yet.
 * @param home The store's root folder.
 */
export const rootedKeyspace = (home: string) => {
  const open = keyspaceAt(keyspaceFile(home));
  const held = Effect.suspend(() => (fileReads.existsSync(keyspaceFile(home)) ? open : Effect.succeed(undefined))) satisfies Effect.Effect<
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
