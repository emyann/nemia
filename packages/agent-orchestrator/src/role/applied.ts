/**
 * What a pass applies of the access a templated factory's tree ships (`accessApplied`, held by `contracts/access-applied.contract.ts`), and
 * the tree's documents as the objects it compares (`shippedOf`). Pure: `applied.verb.ts` reads the tree and the Role door and writes
 * what comes back.
 */
import type { AccessApplied, AccessKind, ShippedAccess } from '../../contracts/access-applied.contract.ts';

/**
 * Each shipped object the store lacks or holds as another spec, and no person's record holds; each record the template wrote that the tree
 * ships no more; and each shipped object a person's record holds, said taken.
 * @param shipped The objects the tree ships, each by its kind, stored name and canonical spec.
 * @param held The records the store holds of those kinds and names and of the template's, each with its origin.
 * @public
 */
export const accessApplied: AccessApplied = (shipped, held) => {
  const person = (kind: AccessKind, name: string) => held.some((h) => h.kind === kind && h.name === name && h.origin === 'user');
  const there = (kind: AccessKind, name: string) => shipped.some((s) => s.kind === kind && s.name === name);
  return {
    write: shipped.filter(
      (s) =>
        !person(s.kind, s.name) &&
        !held.some((h) => h.kind === s.kind && h.name === s.name && h.origin === 'template' && h.spec === s.spec),
    ),
    remove: held.filter((h) => h.origin === 'template' && !there(h.kind, h.name)).map((h) => ({ kind: h.kind, name: h.name })),
    taken: shipped.filter((s) => person(s.kind, s.name)).map((s) => ({ kind: s.kind, name: s.name })),
  };
};

/**
 * `value` as JSON with its keys in order, so two specs of one meaning are one text.
 * @param value The data to write: maps, lists and plain values.
 */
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
export const storedName = (kind: AccessKind, factory: string, name: string) => (kind === 'ClusterRoleBinding' ? `${factory}-${name}` : name);

/**
 * The tree's documents as shipped objects: each under the name it is stored by (`storedName`), a ClusterRoleBinding's every subject pinned
 * to `factory`, and each spec as canonical JSON.
 * @param factory The factory the template is applied to.
 * @param documents The tree's documents of access.
 */
export const shippedOf = (factory: string, documents: readonly AccessDocument[]) =>
  documents.map((doc) => {
    const spec =
      doc.kind === 'ClusterRoleBinding' && typeof doc.spec === 'object' && doc.spec !== null && 'subjects' in doc.spec
        ? { ...doc.spec, subjects: (doc.spec.subjects as readonly object[]).map((subject) => ({ ...subject, namespace: factory })) }
        : doc.spec;
    return { kind: doc.kind, name: storedName(doc.kind, factory, doc.name), spec: canonical(spec) } satisfies ShippedAccess;
  });
