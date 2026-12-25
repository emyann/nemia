/**
 * The pass that keeps a templated factory's access records equal to its tree (`accessKept`): the Roles, RoleBindings and
 * ClusterRoleBindings its template carries, `roles/<name>/role.yaml`, `rolebindings/<name>/rolebinding.yaml` and
 * `clusterrolebindings/<name>/clusterrolebinding.yaml`, written into the Role door as the template's, as `kubectl apply` keeps a
 * namespace's objects to its manifests. Level-triggered: it reads the tree and the door and carries nothing between passes.
 */
import { Effect } from 'effect';
import type { RoleBindingSpec, RoleSpec } from 'objects';
import type { AccessKind, AccessRef, HeldAccess } from '../../contracts/access-applied.contract.ts';
import type { Condition } from '../factory/applied/applied.store.ts';
import { accessApplied, canonical, pinnedSpec, shippedOf, storedName, type AccessDocument } from './applied.ts';
import { gateReachOf, treeAccessOf } from './gate-role.ts';
import { rulesOfRoleRef } from './role-ref.store.ts';
import { RoleDoor, type RoleDoorShape, type RoleRecord } from './role.store.ts';

/** The access documents of a factory's tree as read (`accessIn`), or the first file that does not read and why. */
type AccessRead = { readonly documents: readonly AccessDocument[] } | { readonly unread: string; readonly why: string };

/** The condition `AccessApplied` of a pass. */
const said = (status: boolean, reason: Condition['reason'], message: string) =>
  ({ type: 'AccessApplied', status: status ? 'True' : 'False', reason, message }) satisfies Condition;

/** What a refusal says: its message, else its words. */
const messageOf = (err: unknown) =>
  typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string' ? err.message : String(err);

/** One collection of the door, as this pass reads and writes it. */
type Collection = {
  readonly list: (namespace: string | null) => Effect.Effect<readonly RoleRecord<unknown>[], unknown>;
  readonly templated: () => Effect.Effect<readonly RoleRecord<unknown>[], unknown>;
  readonly write: (record: RoleRecord<never>) => Effect.Effect<unknown, unknown>;
  readonly remove: (namespace: string | null, name: string, origin: 'template') => Effect.Effect<boolean, unknown>;
};

/** Each kind's collection of the door and the namespace its records are in. */
const collectionsOf = (door: RoleDoorShape, factory: string) =>
  ({
    Role: { collection: door.roles, namespace: factory },
    RoleBinding: { collection: door.bindings, namespace: factory },
    ClusterRoleBinding: { collection: door.clusterBindings, namespace: null },
  }) satisfies Record<AccessKind, { collection: Collection; namespace: string | null }>;

/** The records of the door a pass compares: the factory's own of each kind, and any record that holds a name the tree carries. */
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

/**
 * Whether writing `object` of `factory`'s tree would hand a gate that names a role to someone (`treeAccessOf`): a Role some binding of the
 * factory names that would answer a gate it does not answer now, or a binding to a role that answers one. No caller writes a tree, so
 * nobody's hold is there to judge.
 */
const handsAGate = Effect.fnUntraced(function* (factory: string, object: AccessRef, spec: unknown) {
  const door = yield* RoleDoor;
  if (object.kind === 'Role') {
    const was = (yield* door.roles.read(factory, object.name))?.spec.rules ?? [];
    const bound = (yield* door.bindings.list(factory)).some(
      ({ spec: { roleRef } }) => roleRef.kind === 'Role' && roleRef.name === object.name,
    );
    return treeAccessOf('role', gateReachOf(was), gateReachOf((spec as RoleSpec).rules), bound) === 'HandsAGate';
  }
  const rules = (yield* rulesOfRoleRef(door, object.kind === 'RoleBinding' ? factory : null, (spec as RoleBindingSpec).roleRef)) ?? [];
  return treeAccessOf('binding', gateReachOf([]), gateReachOf(rules), true) === 'HandsAGate';
});

/** What a pass says once it has applied: taken, kept, or nothing where the tree carries none and nothing of the template's was held. */
function conditionOf(carried: number, removed: number, taken: readonly { kind: AccessKind; name: string }[]) {
  if (taken.length > 0) {
    const names = taken.map((t) => `${t.kind} ${t.name}`).join(', ');
    return said(
      false,
      'AccessTaken',
      `${names} ${taken.length === 1 ? 'is' : 'are'} written by a person, and the tree carries the same name: remove the person's with a DELETE of its path in the api, or give the tree's file another name, and the next pass applies it.`,
    );
  }
  if (carried === 0 && removed === 0) return undefined;
  return said(true, 'AccessKept', `The access the tree carries is held: ${carried} object${carried === 1 ? '' : 's'}.`);
}

/**
 * The access `factory`'s tree carries, applied through the Role door: each carried object the store lacks or holds as another spec written
 * as the template's (a ClusterRoleBinding as `<factory>-<name>`, its subjects pinned to the factory, and the factory remembered), each
 * record the template wrote that the tree carries no more removed, and a record the person wrote left as it is. Its condition,
 * `AccessApplied`: `True` and `AccessKept`; `False` and `AccessTaken` naming each object a person's record holds and the fix; `False` and
 * `AccessHandsAGate` naming each object left unwritten since it would let someone answer a gate that names a role (`handsAGate`); or
 * `False` and `AccessUnread` naming the file of the tree that does not read, where nothing is written or removed this pass. None where the
 * tree carries none and nothing of the template's is held.
 * @param factory The factory's name.
 * @param read The access documents of the factory's tree, or the file that does not read (`accessIn`).
 */
export const accessKept = Effect.fn('accessKept')(function* (factory: string, read: AccessRead) {
  if ('unread' in read)
    return said(
      false,
      'AccessUnread',
      `${read.unread} does not read (${read.why}): fix the file in the tree, and the next pass applies the access. Nothing of the access was written or removed.`,
    );
  const carried = shippedOf(factory, read.documents);
  const specs = new Map(read.documents.map((doc) => [`${doc.kind}/${storedName(doc.kind, factory, doc.name)}`, pinnedSpec(factory, doc)]));
  const collections = collectionsOf(yield* RoleDoor, factory);
  const held = yield* heldOf(collections, factory, new Set(specs.keys()));
  const plan = accessApplied(carried, held);
  const refused: string[] = [];
  const refusal = (ref: AccessRef) => (err: unknown) =>
    Effect.sync(() => {
      refused.push(`${ref.kind} ${ref.name}: ${messageOf(err)}`);
    });
  const handing: AccessRef[] = [];
  const rolesFirst = [...plan.write.filter((o) => o.kind === 'Role'), ...plan.write.filter((o) => o.kind !== 'Role')];
  for (const object of rolesFirst) {
    const { collection, namespace }: { collection: Collection; namespace: string | null } = collections[object.kind];
    const hands = yield* Effect.result(handsAGate(factory, object, specs.get(`${object.kind}/${object.name}`)));
    if (hands._tag === 'Failure') yield* refusal(object)(hands.failure);
    else if (hands.success) handing.push({ kind: object.kind, name: object.name });
    if (hands._tag === 'Failure' || hands.success) continue;
    yield* collection
      .write({
        namespace,
        name: object.name,
        since: new Date().toISOString(),
        spec: specs.get(`${object.kind}/${object.name}`) as never,
        origin: 'template',
        ...(object.kind === 'ClusterRoleBinding' ? { factory } : {}),
      })
      .pipe(Effect.catch(refusal(object)));
  }
  for (const ref of plan.remove) {
    const { collection, namespace }: { collection: Collection; namespace: string | null } = collections[ref.kind];
    yield* collection.remove(namespace, ref.name, 'template').pipe(Effect.catch(refusal(ref)));
  }
  if (refused.length > 0)
    return said(
      false,
      'AccessUnread',
      `The Role door refused ${refused.join('; ')}: fix or remove the file in the tree, and the next pass applies the access.`,
    );
  if (handing.length > 0)
    return said(
      false,
      'AccessHandsAGate',
      `${handing.map((ref) => `${ref.kind} ${ref.name}`).join(', ')} would let someone answer a gate that names a role, which no tree may: someone who holds that role writes it (nemia apply -f <file>, or a PUT of its path in the api), and the tree's file is removed.`,
    );
  return conditionOf(carried.length, plan.remove.length, plan.taken);
});

/**
 * Removes each record the template wrote whose factory is none of `live`, the factories whose tree carries access: a Role or RoleBinding
 * of a namespace no live factory holds, a ClusterRoleBinding whose remembered factory is none. A factory removed, or filed again with no
 * template, so leaves nothing of its template's access to a factory that takes its name. Level-triggered: it reads the door and decides.
 * @param live The names of the factories made from a template whose tree is held.
 */
export const accessSwept = Effect.fn('accessSwept')(function* (live: readonly string[]) {
  const door = yield* RoleDoor;
  const kept = new Set(live);
  const sweep = (collection: Collection) =>
    Effect.gen(function* () {
      let removed = 0;
      for (const record of yield* collection.templated()) {
        const owner = record.factory ?? record.namespace;
        if (owner !== null && kept.has(owner)) continue;
        if (yield* collection.remove(record.namespace, record.name, 'template')) removed += 1;
      }
      return removed;
    });
  return (yield* sweep(door.roles)) + (yield* sweep(door.bindings)) + (yield* sweep(door.clusterBindings));
});
