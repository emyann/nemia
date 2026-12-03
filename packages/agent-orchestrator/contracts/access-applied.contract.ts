/**
 * What a pass applies of the access a templated factory's tree ships (agent-orchestrator, src/role/applied.ts, `accessApplied`), as
 * `kubectl apply` keeps a namespace's objects to their manifests: the tree's Roles, RoleBindings and ClusterRoleBindings (`shipped`, each
 * by its kind, the name it is stored under and its spec as canonical JSON), against the records the store holds under those kinds and
 * names, and the records the factory's template wrote before (`held`, each with its origin). A record the template wrote is the tree's
 * to keep: it is written where its spec differs and removed once the tree ships it no more. A record the person wrote is theirs: nothing
 * here writes or removes it, and a shipped object of its kind and name is said to be taken. Level-triggered: a pass over a store that
 * already holds what the tree ships writes and removes nothing. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The kinds a template ships of access: a factory's Role and RoleBinding, and a ClusterRoleBinding pinned to the factory. */
export type AccessKind = 'Role' | 'RoleBinding' | 'ClusterRoleBinding';

/**
 * Who wrote a record: `template`, the factory's template, kept from its tree; or `user`, the person, by a write or an approved proposal.
 * The words objects' `ROLE_ORIGINS` holds but `builtin`, which names no record.
 */
export type HeldOrigin = 'template' | 'user';

/** One object of access the tree ships: its kind, the name it is stored under, and its spec as canonical JSON. */
export type ShippedAccess = { readonly kind: AccessKind; readonly name: string; readonly spec: string };

/** One record the store holds: its kind, its name, its spec as canonical JSON, and who wrote it. */
export type HeldAccess = { readonly kind: AccessKind; readonly name: string; readonly spec: string; readonly origin: HeldOrigin };

/** An object of access by its kind and name. */
export type AccessRef = { readonly kind: AccessKind; readonly name: string };

/**
 * What a pass does: the shipped objects it writes, as the template's; the template's records it removes; and the shipped objects whose
 * kind and name a person's record holds, left to the person and said.
 */
export type AccessPlan = {
  readonly write: readonly ShippedAccess[];
  readonly remove: readonly AccessRef[];
  readonly taken: readonly AccessRef[];
};

/** Whether `a` and `b` name one object: the same kind and name. */
const same = (a: AccessRef, b: AccessRef) => a.kind === b.kind && a.name === b.name;

/** The record `held` holds of `ref`'s kind and name, or none. */
const recordOf = (held: readonly HeldAccess[], ref: AccessRef) => held.find((h) => same(h, ref));

/** Whether no two of `refs` name one object. */
const unique = (refs: readonly AccessRef[]) => refs.every((a, i) => refs.every((b, j) => i === j || !same(a, b)));

/** Whether a person's record holds `ref`'s kind and name. */
const personHolds = (held: readonly HeldAccess[], ref: AccessRef) => recordOf(held, ref)?.origin === 'user';

/** Whether the store holds `shipped` already as the template's, with its spec. */
const inPlace = (held: readonly HeldAccess[], shipped: ShippedAccess) => {
  const record = recordOf(held, shipped);
  return record !== undefined && record.origin === 'template' && record.spec === shipped.spec;
};

const accessAppliedSpec = spec<(shipped: readonly ShippedAccess[], held: readonly HeldAccess[]) => AccessPlan>({
  requires: ({ input: [shipped, held] }) => unique(shipped) && unique(held),
  ensures: {
    writesWhatIsMissingOrChanged: {
      description:
        'Each shipped object no person holds is written where the store lacks it or holds another spec of it as the template’s',
      condition: ({ input: [shipped, held], output }) =>
        shipped.every((s) => personHolds(held, s) || inPlace(held, s) || output.write.some((w) => same(w, s) && w.spec === s.spec)),
    },
    writesOnlyWhatIsShipped: {
      description: 'Each write is a shipped object, as the tree ships it',
      condition: ({ input: [shipped], output }) => output.write.every((w) => shipped.some((s) => same(s, w) && s.spec === w.spec)),
    },
    writesNothingInPlace: {
      description: 'A shipped object the store already holds as the template’s, with its spec, is not written again',
      condition: ({ input: [shipped, held], output }) => output.write.every((w) => !shipped.some((s) => same(s, w) && inPlace(held, s))),
    },
    neverWritesAPersonsRecord: {
      description: 'No write names a record the person wrote',
      condition: ({ input: [, held], output }) => output.write.every((w) => !personHolds(held, w)),
    },
    takenIsSaid: {
      description: 'Each shipped object whose kind and name a person’s record holds is said taken, and nothing else is',
      condition: ({ input: [shipped, held], output }) =>
        shipped.every((s) => !personHolds(held, s) || output.taken.some((t) => same(t, s))) &&
        output.taken.every((t) => personHolds(held, t) && shipped.some((s) => same(s, t))),
    },
    removesWhatIsShippedNoMore: {
      description: 'Each record the template wrote that the tree ships no more is removed',
      condition: ({ input: [shipped, held], output }) =>
        held.every((h) => h.origin !== 'template' || shipped.some((s) => same(s, h)) || output.remove.some((r) => same(r, h))),
    },
    removesOnlyTheTemplatesOwn: {
      description: 'Each removal is a record the template wrote that the tree ships no more: never a person’s, never one still shipped',
      condition: ({ input: [shipped, held], output }) =>
        output.remove.every((r) => recordOf(held, r)?.origin === 'template' && !shipped.some((s) => same(s, r))),
    },
  },
});

/**
 * `accessApplied`'s type, which `src/role/applied.ts` takes: what a pass writes, removes and says taken, from the access the factory's
 * tree ships and the records the store holds of those kinds and names and of the template's.
 */
export type AccessApplied = Implementation<typeof accessAppliedSpec>;
