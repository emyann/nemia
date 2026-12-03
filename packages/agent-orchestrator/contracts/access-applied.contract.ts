/**
 * What a pass applies of the access a templated factory's tree carries (agent-orchestrator, src/role/applied.ts, `accessApplied`), as
 * `kubectl apply` keeps a namespace's objects to their manifests: the tree's Roles, RoleBindings and ClusterRoleBindings (`carried`, each
 * by its kind, the name it is stored under and its spec as canonical JSON), against the records the store holds under those kinds and
 * names, and the records the factory's template wrote before (`held`, each with its origin). A record the template wrote is the tree's
 * to keep: it is written where its spec differs and removed once the tree carries it no more. A record the person wrote is theirs: nothing
 * here writes or removes it, and a carried object of its kind and name is said to be taken. Level-triggered: a pass over a store that
 * already holds what the tree carries writes and removes nothing. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The kinds a template carries of access: a factory's Role and RoleBinding, and a ClusterRoleBinding pinned to the factory. */
export type AccessKind = 'Role' | 'RoleBinding' | 'ClusterRoleBinding';

/**
 * Who wrote a record: `template`, the factory's template, kept from its tree; or `user`, the person, by a write or an approved proposal.
 * The words objects' `ROLE_ORIGINS` holds but `builtin`, which names no record.
 */
export type HeldOrigin = 'template' | 'user';

/** One object of access the tree carries: its kind, the name it is stored under, and its spec as canonical JSON. */
export type ShippedAccess = { readonly kind: AccessKind; readonly name: string; readonly spec: string };

/** One record the store holds: its kind, its name, its spec as canonical JSON, and who wrote it. */
export type HeldAccess = { readonly kind: AccessKind; readonly name: string; readonly spec: string; readonly origin: HeldOrigin };

/** An object of access by its kind and name. */
export type AccessRef = { readonly kind: AccessKind; readonly name: string };

/**
 * What a pass does: the carried objects it writes, as the template's; the template's records it removes; and the carried objects whose
 * kind and name a person's record holds, left to the person and said.
 */
export type AccessPlan = {
  readonly write: readonly ShippedAccess[];
  readonly remove: readonly AccessRef[];
  readonly taken: readonly AccessRef[];
};

/** Whether `a` and `b` name one object: the same kind and name. */
const same = (a: AccessRef, b: AccessRef) => a.kind === b.kind && a.name === b.name;

/** Whether no two of `refs` name one object. */
const unique = (refs: readonly AccessRef[]) => refs.every((a, i) => refs.every((b, j) => i === j || !same(a, b)));

/** Whether a pass writes a carried object, given the record the store holds of its kind and name, if any. */
const writesSpec = spec<(record: HeldAccess | undefined, carried: ShippedAccess) => boolean>({
  ensures: {
    missingIsWritten: {
      description: 'A carried object the store lacks is written',
      condition: ({ input: [record], output }) => (record === undefined ? output : true),
    },
    changedIsWritten: {
      description: 'A carried object the store holds as the template’s with another spec is written',
      condition: ({ input: [record, carried], output }) =>
        record !== undefined && record.origin === 'template' && record.spec !== carried.spec ? output : true,
    },
    inPlaceIsKept: {
      description: 'A carried object the store already holds as the template’s, with its spec, is not written',
      condition: ({ input: [record, carried], output }) =>
        record !== undefined && record.origin === 'template' && record.spec === carried.spec ? !output : true,
    },
    aPersonsIsKept: {
      description: 'A carried object a person’s record holds is not written',
      condition: ({ input: [record], output }) => (record !== undefined && record.origin === 'user' ? !output : true),
    },
  },
});

/** Whether a pass writes one carried object, given the record the store holds of its kind and name, if any. */
export type WritesAccess = Implementation<typeof writesSpec>;

const takenSpec = spec<(record: HeldAccess | undefined) => boolean>({
  ensures: {
    aPersonsIsTaken: {
      description: 'A carried object a person’s record holds is said taken',
      condition: ({ input: [record], output }) => (record !== undefined && record.origin === 'user' ? output : true),
    },
    nothingElseIsTaken: {
      description: 'A carried object no person’s record holds is not said taken',
      condition: ({ input: [record], output }) => (record === undefined || record.origin === 'template' ? !output : true),
    },
  },
});

/** Whether one carried object is said taken, given the record the store holds of its kind and name, if any. */
export type TakesAccess = Implementation<typeof takenSpec>;

const removesSpec = spec<(record: HeldAccess, carried: boolean) => boolean>({
  ensures: {
    uncarriedTemplateIsRemoved: {
      description: 'A record the template wrote that the tree carries no more is removed',
      condition: ({ input: [record, carried], output }) => (record.origin === 'template' && !carried ? output : true),
    },
    carriedIsKept: {
      description: 'A record the tree still carries is not removed',
      condition: ({ input: [, carried], output }) => (carried ? !output : true),
    },
    aPersonsIsNeverRemoved: {
      description: 'A record a person wrote is not removed',
      condition: ({ input: [record], output }) => (record.origin === 'user' ? !output : true),
    },
  },
});

/** Whether one held record is removed, given whether the tree still carries its kind and name. */
export type RemovesAccess = Implementation<typeof removesSpec>;

const accessAppliedSpec = spec<(carried: readonly ShippedAccess[], held: readonly HeldAccess[]) => AccessPlan>({
  requires: ({ input: [carried, held] }) => unique(carried) && unique(held),
  ensures: {
    writesOnlyWhatIsShipped: {
      description: 'Each write is a carried object, as the tree carries it',
      condition: ({ input: [carried], output }) => output.write.every((w) => carried.some((s) => same(s, w) && s.spec === w.spec)),
    },
  },
});

/**
 * `accessApplied`'s type, which `src/role/applied.ts` takes: what a pass writes, removes and says taken, from the access the factory's
 * tree carries and the records the store holds of those kinds and names and of the template's.
 */
export type AccessApplied = Implementation<typeof accessAppliedSpec>;
