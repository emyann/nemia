/**
 * The pass that keeps a templated factory's access records equal to its tree (`accessKept`): the Roles, RoleBindings and
 * ClusterRoleBindings its template ships, `roles/<name>/role.yaml`, `rolebindings/<name>/rolebinding.yaml` and
 * `clusterrolebindings/<name>/clusterrolebinding.yaml`, written into the Role door as the template's, as `kubectl apply` keeps a
 * namespace's objects to its manifests. Level-triggered: it reads the tree and the door and carries nothing between passes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Result, Schema } from 'effect';
import { parse } from 'yaml';
import { ClusterRoleBindingSpec, RoleBindingSpec, RoleSpec } from 'objects';
import type { AccessKind, HeldAccess } from '../../contracts/access-applied.contract.ts';
import type { Condition } from '../factory/applied/applied.store.ts';
import { accessApplied, canonical, pinnedSpec, shippedOf, storedName, type AccessDocument } from './applied.ts';
import { RoleDoor, type RoleDoorShape, type RoleRecord } from './role.store.ts';

/** Where each kind of access sits in a tree, and the Schema of its spec. */
const KINDS = [
  { kind: 'Role', holder: 'roles', leaf: 'role.yaml', schema: RoleSpec },
  { kind: 'RoleBinding', holder: 'rolebindings', leaf: 'rolebinding.yaml', schema: RoleBindingSpec },
  { kind: 'ClusterRoleBinding', holder: 'clusterrolebindings', leaf: 'clusterrolebinding.yaml', schema: ClusterRoleBindingSpec },
] as const;

/** The document of `kind` in `file` of `tree`, or why it does not read. */
function readDocument(tree: string, file: string, kind: AccessKind, schema: Schema.Codec<unknown>) {
  try {
    const doc = parse(fs.readFileSync(path.join(tree, file), 'utf8')) as { spec?: unknown } | null;
    const decoded = Schema.decodeUnknownResult(schema)(doc?.spec);
    return Result.isFailure(decoded) ? { why: `its spec is not what a ${kind} holds` } : { spec: decoded.success };
  } catch (err) {
    return { why: err instanceof Error ? err.message : String(err) };
  }
}

/** The documents of access `tree` holds, or the first file that does not read as its kind's: its path and why. */
function readTree(tree: string) {
  const documents: AccessDocument[] = [];
  for (const { kind, holder, leaf, schema } of KINDS) {
    const dir = path.join(tree, holder);
    const names = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
    for (const name of names.filter((n) => fs.existsSync(path.join(dir, n, leaf)))) {
      const file = `${holder}/${name}/${leaf}`;
      const read = readDocument(tree, file, kind, schema as Schema.Codec<unknown>);
      if ('why' in read) return { unread: file, why: read.why };
      documents.push({ kind, name, spec: read.spec });
    }
  }
  return { documents };
}

/** The condition `AccessApplied` of a pass. */
const said = (status: boolean, reason: Condition['reason'], message: string) =>
  ({ type: 'AccessApplied', status: status ? 'True' : 'False', reason, message }) satisfies Condition;

/** One collection of the door, as this pass reads and writes it. */
type Collection = {
  readonly list: (namespace: string | null) => Effect.Effect<readonly RoleRecord<unknown>[], unknown>;
  readonly write: (record: RoleRecord<never>) => Effect.Effect<unknown, unknown>;
  readonly remove: (namespace: string | null, name: string, origin: 'template') => Effect.Effect<boolean, unknown>;
};

/** Each kind's collection of the door and the namespace its records are in. */
const collectionsOf = (door: RoleDoorShape, factory: string) =>
  ({
    Role: { collection: door.roles as unknown as Collection, namespace: factory },
    RoleBinding: { collection: door.bindings as unknown as Collection, namespace: factory },
    ClusterRoleBinding: { collection: door.clusterBindings as unknown as Collection, namespace: null },
  }) satisfies Record<AccessKind, { collection: Collection; namespace: string | null }>;

/** The records of the door a pass compares: the factory's own of each kind, and any record that holds a name the tree ships. */
const heldOf = Effect.fn('heldOf')(function* (
  collections: ReturnType<typeof collectionsOf>,
  factory: string,
  shippedNames: ReadonlySet<string>,
) {
  const held: HeldAccess[] = [];
  for (const kind of Object.keys(collections) as AccessKind[]) {
    const { collection, namespace } = collections[kind];
    for (const record of yield* collection.list(namespace)) {
      const mine = kind !== 'ClusterRoleBinding' || record.factory === factory;
      if (mine || shippedNames.has(`${kind}/${record.name}`))
        held.push({
          kind,
          name: record.name,
          spec: canonical(record.spec),
          origin: record.origin === 'template' && mine ? 'template' : 'user',
        });
    }
  }
  return held;
});

/** What a pass says once it has applied: taken, kept, or nothing where the tree ships none and nothing of the template's was held. */
function conditionOf(shipped: number, removed: number, taken: readonly { kind: AccessKind; name: string }[]) {
  if (taken.length > 0) {
    const names = taken.map((t) => `${t.kind} ${t.name}`).join(', ');
    return said(
      false,
      'AccessTaken',
      `${names} ${taken.length === 1 ? 'is' : 'are'} written by a person, and the tree ships the same name: remove the person's with a DELETE of its path in the api, or give the tree's file another name, and the next pass applies it.`,
    );
  }
  if (shipped === 0 && removed === 0) return undefined;
  return said(true, 'AccessKept', `The access the tree ships is held: ${shipped} object${shipped === 1 ? '' : 's'}.`);
}

/**
 * The access `factory`'s tree ships, applied through the Role door: each shipped object the store lacks or holds as another spec written
 * as the template's (a ClusterRoleBinding as `<factory>-<name>`, its subjects pinned to the factory, and the factory remembered), each
 * record the template wrote that the tree ships no more removed, and a record the person wrote left as it is. Its condition,
 * `AccessApplied`: `True` and `AccessKept`; `False` and `AccessTaken` naming each object a person's record holds and the fix; or
 * `False` and `AccessUnread` naming the file of the tree that does not read, where nothing is written or removed this pass. None where the
 * tree ships none and nothing of the template's is held.
 * @param factory The factory's name.
 * @param tree The factory's tree folder.
 */
export const accessKept = Effect.fn('accessKept')(function* (factory: string, tree: string) {
  const read = readTree(tree);
  if ('unread' in read)
    return said(
      false,
      'AccessUnread',
      `${read.unread} does not read (${read.why}): fix the file in the tree, and the next pass applies the access. Nothing of the access was written or removed.`,
    );
  const shipped = shippedOf(factory, read.documents);
  const specs = new Map(read.documents.map((doc) => [`${doc.kind}/${storedName(doc.kind, factory, doc.name)}`, pinnedSpec(factory, doc)]));
  const collections = collectionsOf(yield* RoleDoor, factory);
  const held = yield* heldOf(collections, factory, new Set(specs.keys()));
  const plan = accessApplied(shipped, held);
  for (const object of plan.write) {
    const { collection, namespace } = collections[object.kind];
    yield* collection.write({
      namespace,
      name: object.name,
      since: new Date().toISOString(),
      spec: specs.get(`${object.kind}/${object.name}`) as never,
      origin: 'template',
      ...(object.kind === 'ClusterRoleBinding' ? { factory } : {}),
    });
  }
  for (const ref of plan.remove) yield* collections[ref.kind].collection.remove(collections[ref.kind].namespace, ref.name, 'template');
  return conditionOf(shipped.length, plan.remove.length, plan.taken);
});
