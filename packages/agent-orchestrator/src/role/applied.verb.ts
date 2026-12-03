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
import { accessApplied, canonical, shippedOf, type AccessDocument } from './applied.ts';
import { RoleDoor, type RoleRecord } from './role.store.ts';

/** Where each kind of access sits in a tree, and the Schema of its spec. */
const KINDS = [
  { kind: 'Role', holder: 'roles', leaf: 'role.yaml', schema: RoleSpec },
  { kind: 'RoleBinding', holder: 'rolebindings', leaf: 'rolebinding.yaml', schema: RoleBindingSpec },
  { kind: 'ClusterRoleBinding', holder: 'clusterrolebindings', leaf: 'clusterrolebinding.yaml', schema: ClusterRoleBindingSpec },
] as const;

/** The documents of access `tree` holds, or the first file that does not read as its kind's: its path and why. */
function readTree(tree: string) {
  const documents: AccessDocument[] = [];
  for (const { kind, holder, leaf, schema } of KINDS) {
    const dir = path.join(tree, holder);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      const file = `${holder}/${name}/${leaf}`;
      const full = path.join(tree, file);
      if (!fs.existsSync(full)) continue;
      try {
        const doc = parse(fs.readFileSync(full, 'utf8')) as { spec?: unknown } | null;
        const decoded = Schema.decodeUnknownResult(schema as Schema.Codec<unknown>)(doc?.spec);
        if (Result.isFailure(decoded)) return { unread: file, why: 'its spec is not what a ' + kind + ' holds' };
        documents.push({ kind, name, spec: decoded.success });
      } catch (err) {
        return { unread: file, why: err instanceof Error ? err.message : String(err) };
      }
    }
  }
  return { documents };
}

/** The condition `AccessApplied` of a pass. */
const said = (status: boolean, reason: Condition['reason'], message: string) =>
  ({ type: 'AccessApplied', status: status ? 'True' : 'False', reason, message }) satisfies Condition;

/** The shape of one collection of the door, as this pass reads and writes it. */
type Collection = {
  readonly list: (namespace: string | null) => Effect.Effect<readonly RoleRecord<unknown>[], unknown>;
  readonly write: (record: RoleRecord<never>) => Effect.Effect<unknown, unknown>;
  readonly remove: (namespace: string | null, name: string, origin: 'template') => Effect.Effect<boolean, unknown>;
};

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
  const door = yield* RoleDoor;
  const collections = {
    Role: { collection: door.roles as unknown as Collection, namespace: factory },
    RoleBinding: { collection: door.bindings as unknown as Collection, namespace: factory },
    ClusterRoleBinding: { collection: door.clusterBindings as unknown as Collection, namespace: null },
  } satisfies Record<AccessKind, { collection: Collection; namespace: string | null }>;
  const shippedNames = new Set(shipped.map((s) => `${s.kind}/${s.name}`));
  const held: HeldAccess[] = [];
  for (const kind of Object.keys(collections) as AccessKind[]) {
    const { collection, namespace } = collections[kind];
    for (const record of yield* collection.list(namespace)) {
      const mine = kind === 'ClusterRoleBinding' ? record.factory === factory : true;
      if (mine || shippedNames.has(`${kind}/${record.name}`))
        held.push({ kind, name: record.name, spec: canonical(record.spec), origin: record.origin === 'template' && mine ? 'template' : 'user' });
    }
  }
  const plan = accessApplied(shipped, held);
  for (const object of plan.write) {
    const { collection, namespace } = collections[object.kind];
    yield* collection.write({
      namespace,
      name: object.name,
      since: new Date().toISOString(),
      spec: JSON.parse(object.spec) as never,
      origin: 'template',
      ...(object.kind === 'ClusterRoleBinding' ? { factory } : {}),
    });
  }
  for (const ref of plan.remove) {
    const { collection, namespace } = collections[ref.kind];
    yield* collection.remove(namespace, ref.name, 'template');
  }
  if (plan.taken.length > 0) {
    const names = plan.taken.map((t) => `${t.kind} ${t.name}`).join(', ');
    return said(
      false,
      'AccessTaken',
      `${names} ${plan.taken.length === 1 ? 'is' : 'are'} written by a person, and the tree ships the same name: remove the person's with a DELETE of its path in the api, or give the tree's file another name, and the next pass applies it.`,
    );
  }
  if (shipped.length === 0 && plan.remove.length === 0) return undefined;
  return said(true, 'AccessKept', `The access the tree ships is held: ${shipped.length} object${shipped.length === 1 ? '' : 's'}.`);
});

