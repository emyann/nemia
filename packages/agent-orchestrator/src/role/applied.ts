/**
 * What a pass applies of the access a templated factory's tree carries (`accessApplied`, held by
 * `contracts/access-applied.contract.ts`), and the tree's documents as the objects it compares (`shippedOf`). Pure: `applied.store.ts`
 * reads the tree and the Role door and writes what comes back.
 */
import type {
  AccessApplied,
  AccessKind,
  AccessRef,
  HeldAccess,
  RemovesAccess,
  ShippedAccess,
  TakesAccess,
  WritesAccess,
} from '../../contracts/access-applied.contract.ts';

/** Whether `a` and `b` name one object: the same kind and name. */
const same = (a: AccessRef, b: AccessRef) => a.kind === b.kind && a.name === b.name;

/** The record `held` holds of `ref`'s kind and name, or none. */
const recordOf = (held: readonly HeldAccess[], ref: AccessRef) => held.find((h) => same(h, ref));

/**
 * Whether a pass writes a carried object.
 * @param record The record the store holds of its kind and name, if any.
 * @param carried The carried object.
 * @public
 */
export const writes: WritesAccess = (record, carried) =>
  record === undefined || (record.origin === 'template' && record.spec !== carried.spec);

/**
 * Whether a carried object is said taken.
 * @param record The record the store holds of its kind and name, if any.
 * @public
 */
export const takes: TakesAccess = (record) => record !== undefined && record.origin === 'user';

/**
 * Whether a held record is removed.
 * @param record The record the store holds.
 * @param carried Whether the tree still carries its kind and name.
 * @public
 */
export const removes: RemovesAccess = (record, carried) => record.origin === 'template' && !carried;

/**
 * Each carried object the store lacks or holds as another spec, and no person's record holds; each record the template wrote that the tree
 * carries no more; and each carried object a person's record holds, said taken.
 * @param carried The objects the tree carries, each by its kind, stored name and canonical spec.
 * @param held The records the store holds of those kinds and names and of the template's, each with its origin.
 * @public
 */
export const accessApplied: AccessApplied = (carried, held) => ({
  write: carried.filter((s) => writes(recordOf(held, s), s)),
  remove: held
    .filter((h) =>
      removes(
        h,
        carried.some((s) => same(s, h)),
      ),
    )
    .map((h) => ({ kind: h.kind, name: h.name })),
  taken: carried.filter((s) => takes(recordOf(held, s))).map((s) => ({ kind: s.kind, name: s.name })),
});

/**
 * `value` as JSON with its keys in order, so two specs of one meaning are one text.
 * @param value The data to write: maps, lists and plain values.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? 'null';
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  return `{${entries
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, v]) => `${JSON.stringify(key)}:${canonical(v)}`)
    .join(',')}}`;
}

/** A document of access of the tree, its spec as objects' Schema decoded it. */
export type AccessDocument = { readonly kind: AccessKind; readonly name: string; readonly spec: unknown };

/**
 * The name a template's object of `kind` is stored under in `factory`: a Role's and a RoleBinding's are its own, in the factory's
 * namespace; a ClusterRoleBinding is store-wide, so its name carries the factory's.
 * @param kind The object's kind.
 * @param factory The factory the template is applied to.
 * @param name The name in the tree.
 */
export const storedName = (kind: AccessKind, factory: string, name: string) =>
  kind === 'ClusterRoleBinding' ? `${factory}-${name}` : name;

/**
 * The spec `doc` is stored with in `factory`: a ClusterRoleBinding's every subject pinned to the factory, any other as it is.
 * @param factory The factory the template is applied to.
 * @param doc The tree's document of access.
 */
export const pinnedSpec = (factory: string, doc: AccessDocument) =>
  doc.kind === 'ClusterRoleBinding' && typeof doc.spec === 'object' && doc.spec !== null && 'subjects' in doc.spec
    ? { ...doc.spec, subjects: (doc.spec.subjects as readonly object[]).map((subject) => ({ ...subject, namespace: factory })) }
    : doc.spec;

/**
 * The tree's documents as carried objects: each under the name it is stored by (`storedName`), a ClusterRoleBinding's every subject pinned
 * to `factory`, and each spec as canonical JSON.
 * @param factory The factory the template is applied to.
 * @param documents The tree's documents of access.
 */
export const shippedOf = (factory: string, documents: readonly AccessDocument[]) =>
  documents.map(
    (doc) =>
      ({
        kind: doc.kind,
        name: storedName(doc.kind, factory, doc.name),
        spec: canonical(pinnedSpec(factory, doc)),
      }) satisfies ShippedAccess,
  );
