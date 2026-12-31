/**
 * The programs over access control a caller asks of the api: list and read the four kinds as objects' `Role`, `ClusterRole`,
 * `RoleBinding` and `ClusterRoleBinding`; write one whole (or, dry-run, check the write and write nothing)
 * and remove one, judged by the roles as any write is, and a write by
 * the escalation rule: a caller writes only what it holds every rule of, at the object's scope (`Forbidden`, `escalates`) and for as long
 * as the write gives it (`endsWritten`; a role has no end), and replaces
 * or removes an object that answers gates naming a role only where it holds that role (`gatesJudged`). A
 * Role and a RoleBinding are in a factory's namespace; the other two are store-wide. Nemia's built-in ClusterRoles (`view`,
 * `edit`, `admin`, `system:discovery`, `system:gates`) and ClusterRoleBindings (`system:owner`, `system:discovery`, `system:gates`)
 * (`builtin.ts`) are read-only: writing or removing one is `Invalid`.
 */
import { Clock, Effect } from 'effect';
import {
  API_VERSION,
  type ClusterRole,
  type ClusterRoleBinding,
  type ClusterRoleBindingSpec,
  type Role,
  type RoleBinding,
  type RoleBindingSpec,
  type RoleRule,
  type RoleSpec,
  type RoleStatus,
  holdEndOf,
} from 'objects';
import { Forbidden, Invalid, NotFound, type Refusal } from '../refusal/refusal.ts';
import { TokenDoor } from '../token/token.store.ts';
import type { GrantCaller, GrantRequest } from '../../contracts/role-grant.contract.ts';
import { grantCallerOf, type ProposalCaller } from '../caller/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { atRevisions, type AtRevisions } from '../object/listed.verb.ts';
import {
  BUILTIN_BINDING_NAMES,
  BUILTIN_ROLE_NAMES,
  DISCOVERY_NAME,
  GATES_NAME,
  OWNER_BINDING_NAME,
  SYSTEM_ROLE_NAMES,
  builtinClusterRoleBindings,
  builtinClusterRoles,
  builtinRoleBindings,
} from './builtin.ts';
import { endsWritten } from './ends-given.ts';
import { credentialVerdictOf, userGrantsOf, type GrantedRules } from './escalation.ts';
import { gateRulesOf } from './gate-role.ts';
import { type EscalationUntil, escalationUntil, gatesHeldBy, grantsAt, lastInstantOf, recordedGrantsEverywhere } from './grant.verb.ts';
import { rulesOfRoleRef } from './role-ref.store.ts';
import { ROLE_WHAT, RoleDoor, type RoleCollection, type RoleKind, type RoleDoorShape, type RoleRecord } from './role.store.ts';

/** When Nemia's built-in roles are said to have been made: the epoch, since they are code and no record. */
const BUILTIN_SINCE = new Date(0).toISOString();

/** What one kind needs to be served: where its records are, how one reads as an object, and what it is called. */
type Serving<Spec, Obj> = {
  readonly kind: RoleKind;
  readonly what: string;
  readonly namespaced: boolean;
  readonly collection: (door: RoleDoorShape) => RoleCollection<Spec>;
  readonly object: (record: RoleRecord<Spec>, at: AtRevisions) => Obj;
  readonly builtins?: (at: AtRevisions, namespace: string | null) => readonly Obj[];
  readonly builtinNames?: readonly string[];
  readonly granted: (
    door: RoleDoorShape,
    namespace: string | null,
    name: string,
    spec: Spec,
  ) => Effect.Effect<readonly GrantedRules[], Refusal>;
  readonly ends: (was: Spec | undefined, next: Spec) => readonly (number | null)[];
};

/** The one end a Role or a ClusterRole gives its rules until: none, whoever holds it. */
const NO_END = () => [null];

/**
 * The rules of the Role or ClusterRole a binding names (`rulesOfRoleRef`), refused `Invalid` where there is none: a binding to a role
 * not yet written would grant whatever rules the role is later given, to subjects chosen by a writer that never held them.
 * @param door The Role door.
 * @param binding The binding's kind and name, which the refusal names.
 * @param namespace The binding's namespace, or null for a ClusterRoleBinding.
 * @param roleRef The role the binding names.
 */
const rulesOfRef = (
  door: RoleDoorShape,
  binding: { readonly kind: RoleKind; readonly name: string },
  namespace: string | null,
  roleRef: RoleBindingSpec['roleRef'],
) =>
  Effect.gen(function* () {
    const rules = yield* rulesOfRoleRef(door, namespace, roleRef);
    if (rules !== undefined) return rules;
    return yield* new Invalid({
      message: `there is no ${roleRef.kind} ${roleRef.name}${namespace === null ? '' : ` in ${namespace}`} for the binding to name: write the ${roleRef.kind} first, then the binding. Nothing was written.`,
      details: { ...binding, causes: [{ reason: 'FieldValueNotFound', field: 'spec.roleRef' }] },
    });
  });

/** Refuses to replace or remove `record` where it answers gates whose role `writer` does not hold; a role that is gone answers none. */
const gatesKept = <Spec, Obj>(serving: Serving<Spec, Obj>, writer: GrantCaller, door: RoleDoorShape, record: RoleRecord<Spec>) =>
  Effect.gen(function* () {
    const held = yield* serving
      .granted(door, record.namespace, record.name, record.spec)
      .pipe(Effect.catchTag('Invalid', () => Effect.succeed<readonly GrantedRules[]>([])));
    yield* gatesJudged(writer, held, serving.kind, record.name);
  });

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
        return [...(serving.builtins?.(revisions, namespace) ?? []), ...records.map((record) => serving.object(record, revisions))];
      }),
    get: (namespace: string | null, name: string) =>
      Effect.gen(function* () {
        const revisions = yield* at;
        const builtin = serving.builtins?.(revisions, namespace).find((object) => object.metadata.name === name);
        if (builtin !== undefined) return builtin;
        const record = yield* serving.collection(yield* RoleDoor).read(namespace, name);
        if (record === undefined)
          return yield* Effect.fail(
            new NotFound({
              message: `there is no ${serving.what} ${name}${serving.namespaced ? ` in ${namespace}` : ''}: write one with a PUT of ${where(namespace, name)}.`,
              details: { kind: serving.kind, name },
            }),
          );
        return serving.object(record, revisions);
      }),
    put: (caller: ProposalCaller, namespace: string | null, name: string, spec: Spec, dryRun: boolean) =>
      Effect.gen(function* () {
        if (builtinNamed(name))
          return yield* Effect.fail(
            new Invalid({
              message: `${name} is one of Nemia's built-in roles, served read-only: write a ${serving.what} of another name and bind that. Nothing was written.`,
              details: { kind: serving.kind, name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
            }),
          );
        const door = yield* RoleDoor;
        const writer = grantCallerOf(caller);
        const replaced = yield* serving.collection(door).read(namespace, name);
        const granted = yield* serving.granted(door, namespace, name, spec);
        yield* objectJudged(writer, granted, serving.kind, name, serving.ends(replaced?.spec, spec));
        if (replaced !== undefined) yield* gatesKept(serving, writer, door, replaced);
        const record = { namespace, name, since: new Date().toISOString(), spec, origin: 'user' } as const;
        const collection = serving.collection(door);
        const kept = dryRun ? yield* collection.check(record) : yield* collection.write(record);
        return serving.object(kept, yield* at);
      }),
    remove: (caller: ProposalCaller, namespace: string | null, name: string) =>
      Effect.gen(function* () {
        if (builtinNamed(name))
          return yield* Effect.fail(
            new Invalid({
              message: `${name} is one of Nemia's built-in roles and cannot be removed: bind another ${serving.what} instead.`,
              details: { kind: serving.kind, name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
            }),
          );
        const roleDoor = yield* RoleDoor;
        const door = serving.collection(roleDoor);
        const record = yield* door.read(namespace, name);
        if (record === undefined)
          return yield* Effect.fail(
            new NotFound({
              message: `there is no ${serving.what} ${name}${serving.namespaced ? ` in ${namespace}` : ''} to remove.`,
              details: { kind: serving.kind, name },
            }),
          );
        yield* gatesKept(serving, grantCallerOf(caller), roleDoor, record);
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
  granted: (_door, namespace, _name, spec) => Effect.succeed([{ scope: namespace, rules: spec.rules }]),
  ends: NO_END,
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
  granted: (_door, _namespace, _name, spec) => Effect.succeed([{ scope: null, rules: spec.rules }]),
  ends: NO_END,
  collection: (door) => door.clusterRoles,
  builtinNames: [...BUILTIN_ROLE_NAMES, ...SYSTEM_ROLE_NAMES],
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
  granted: (door, namespace, name, spec) =>
    Effect.map(
      rulesOfRef(door, { kind: 'RoleBinding', name }, namespace, spec.roleRef),
      (rules) => [{ scope: namespace, rules }] satisfies readonly GrantedRules[],
    ),
  ends: endsWritten,
  collection: (door) => door.bindings,
  builtinNames: BUILTIN_BINDING_NAMES,
  builtins: (at, namespace) =>
    namespace === null
      ? []
      : builtinRoleBindings(namespace, BUILTIN_SINCE).map((binding) => ({
          ...binding,
          spec: { roleRef: { ...binding.spec.roleRef }, subjects: binding.spec.subjects.map((s) => ({ ...s })) },
          metadata: { ...binding.metadata, resourceVersion: at.stamp(undefined, binding.metadata.name) },
        })),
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
  granted: (door, _namespace, name, spec) =>
    Effect.map(
      rulesOfRef(door, { kind: 'ClusterRoleBinding', name }, null, spec.roleRef),
      (rules) => [{ scope: null, rules }] satisfies readonly GrantedRules[],
    ),
  ends: endsWritten,
  collection: (door) => door.clusterBindings,
  builtinNames: [DISCOVERY_NAME, OWNER_BINDING_NAME, GATES_NAME],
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
 * `name`'s role in `factory`; `NotFound` where none is written.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 */
export const roleGet = (factory: string, name: string) => roles.get(factory, name);

/**
 * The role `name` of `factory` written whole by `caller`: the object written.
 * @param caller Who asks: judged by the roles and the escalation rule.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 * @param dryRun Whether to run every check and write nothing: the answer is the object as it would be written.
 */
export const rolePut = (caller: ProposalCaller, factory: string, name: string, spec: RoleSpec, dryRun = false) =>
  roles.put(caller, factory, name, spec, dryRun);

/**
 * The role `name` of `factory` removed by `caller`: the object removed.
 * @param caller Who asks: refused where the object answers a gate that names a role the caller does not hold.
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
 * The store-wide role `name` written whole by `caller`; a built-in name is refused.
 * @param caller Who asks: judged by the roles and the escalation rule.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 * @param dryRun Whether to run every check and write nothing: the answer is the object as it would be written.
 */
export const clusterRolePut = (caller: ProposalCaller, name: string, spec: RoleSpec, dryRun = false) =>
  clusterRoles.put(caller, null, name, spec, dryRun);

/**
 * The store-wide role `name` removed by `caller`; a built-in name is refused.
 * @param caller Who asks: refused where the object answers a gate that names a role the caller does not hold.
 * @param name The object's name.
 */
export const clusterRoleRemove = (caller: ProposalCaller, name: string) => clusterRoles.remove(caller, null, name);

/**
 * The role bindings of `factory`.
 * @param factory The factory whose namespace holds the object.
 */
export const roleBindingsList = (factory: string) => bindings.list(factory);

/**
 * `name`'s role binding in `factory`; `NotFound` where none is written.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 */
export const roleBindingGet = (factory: string, name: string) => bindings.get(factory, name);

/**
 * The role binding `name` of `factory` written whole by `caller`.
 * @param caller Who asks: judged by the roles and the escalation rule.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 * @param dryRun Whether to run every check and write nothing: the answer is the object as it would be written.
 */
export const roleBindingPut = (caller: ProposalCaller, factory: string, name: string, spec: RoleBindingSpec, dryRun = false) =>
  bindings.put(caller, factory, name, spec, dryRun);

/**
 * The role binding `name` of `factory` removed by `caller`.
 * @param caller Who asks: refused where the object answers a gate that names a role the caller does not hold.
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
 * The store-wide role binding `name` written whole by `caller`.
 * @param caller Who asks: judged by the roles and the escalation rule.
 * @param name The object's name.
 * @param spec The object's spec, written whole.
 * @param dryRun Whether to run every check and write nothing: the answer is the object as it would be written.
 */
export const clusterRoleBindingPut = (caller: ProposalCaller, name: string, spec: ClusterRoleBindingSpec, dryRun = false) =>
  clusterBindings.put(caller, null, name, spec, dryRun);

/**
 * The store-wide role binding `name` removed by `caller`.
 * @param caller Who asks: refused where the object answers a gate that names a role the caller does not hold.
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
    const { bindings, clusterBindings } = yield* door.subjects.naming('Agent', agent);
    const factory = bindings.filter((one) => names(one.spec.subjects, one.namespace));
    const store = clusterBindings.filter((one) => names(one.spec.subjects, one.namespace));
    return [...factory, ...store]
      .map((one) => ({ factory: one.namespace, name: one.name, role: one.spec.roleRef.name, since: one.since }) satisfies NamingBinding)
      .sort((a, b) => (a.factory ?? '').localeCompare(b.factory ?? '') || a.name.localeCompare(b.name));
  });

/**
 * The permission `request` is, in words: its verb on its resource, the name it reaches and the factory.
 * @param request The permission a writer does not hold.
 */
const wordsOf = (request: GrantRequest) =>
  `${request.verb} on ${request.resource}${request.subresource === null ? '' : `/${request.subresource}`}${request.name === null ? '' : ` ${request.name}`} ${request.factory === null ? 'store-wide' : `in ${request.factory}`}`;

/** The kinds that carry no end to give: what they grant, they grant for good. */
const ENDLESS: ReadonlySet<RoleKind> = new Set(['Role', 'ClusterRole']);

/**
 * Fails `Forbidden` where `escalation` escalates, naming the permission and the fix.
 * @param escalation The decision.
 * @param kind The kind of the object the write is.
 * @param name The name of the object the write is.
 * @param does What the write does with the permission: `grant` it, or `take away` what the object as it stands gives.
 */
const refuseEscalation = (escalation: EscalationUntil, kind: RoleKind, name: string, does: 'grant' | 'take away') =>
  escalation.decision === 'within'
    ? Effect.void
    : Effect.fail(
        new Forbidden({
          details: { kind, name, causes: [{ reason: 'Escalates' }] },
          message: escalation.soon
            ? `the ${ROLE_WHAT[kind]} ${name} would grant ${wordsOf(escalation.missing)} for longer than you hold it: ${ENDLESS.has(kind) ? 'ask someone who holds it with no end' : 'give an end no later than your own, or ask someone who holds it for longer'} to do this. Nothing was written.`
            : `the ${ROLE_WHAT[kind]} ${name} would ${does} ${wordsOf(escalation.missing)}, which you do not hold: ask someone who holds it to do this, or have a role that grants it bound to you first. Nothing was written.`,
        }),
      );

/**
 * Refuses a write that replaces or removes an object of access which answers gates that name a role (`gateRulesOf`), where the writer does
 * not hold that role: nobody takes a role from its holder but a holder. Any other rule is taken away as before, by whoever may write.
 * @param writer Who writes.
 * @param held What the object grants as it stands, by scope.
 * @param kind The kind of the object.
 * @param name The name of the object.
 */
export const gatesJudged = (writer: GrantCaller, held: readonly GrantedRules[], kind: RoleKind, name: string) =>
  Effect.gen(function* () {
    const gates = held.map(({ scope, rules }) => ({ scope, rules: gateRulesOf(rules) }) satisfies GrantedRules);
    if (gates.every(({ rules }) => rules.length === 0)) return;
    yield* refuseEscalation(yield* escalationUntil(writer, yield* recordedGrantsEverywhere, gates, []), kind, name, 'take away');
  });

/** A caller nobody knows, whom only the group of every caller holds. */
const NOBODY: GrantCaller = { kind: 'user', name: '' };

/**
 * Refuses the write or the removal of a Role or a RoleBinding of `factory` that would hand a gate's role to someone, or take it from its
 * holder, where `writer` does not hold it, just before the write: what an approval judged may have changed since.
 * @param writer Who the write is for, or null where nobody is known.
 * @param factory The factory whose namespace holds the object.
 * @param object The object: its kind, its name, the rules it would grant (none for a removal), and until when it gives them.
 */
export const accessGatesJudged = (
  writer: ProposalCaller | null,
  factory: string,
  object: {
    readonly kind: 'Role' | 'RoleBinding';
    readonly name: string;
    readonly rules: readonly RoleRule[];
    readonly ends: readonly (number | null)[];
  },
) =>
  Effect.gen(function* () {
    const by = writer === null ? NOBODY : grantCallerOf(writer);
    const gates = [{ scope: factory, rules: gateRulesOf(object.rules) }];
    if (gates.some(({ rules }) => rules.length > 0)) yield* objectJudged(by, gates, object.kind, object.name, object.ends);
    yield* gatesJudged(by, yield* gatesHeldBy(object.kind, factory, object.name), object.kind, object.name);
  });

/**
 * Refuses a write of a Role, a ClusterRole or a binding whose rules the writer does not hold at their scope for as long as it gives them.
 * @param writer Who writes.
 * @param granted What the object would grant, by scope.
 * @param kind The kind of the object.
 * @param name The name of the object.
 * @param ends The end of each hold it gives, in milliseconds, null for one with none; empty where it gives no hold.
 */
export const objectJudged = (
  writer: GrantCaller,
  granted: readonly GrantedRules[],
  kind: RoleKind,
  name: string,
  ends: readonly (number | null)[],
) =>
  Effect.gen(function* () {
    yield* refuseEscalation(yield* escalationUntil(writer, yield* recordedGrantsEverywhere, granted, ends), kind, name, 'grant');
  });

/**
 * Refuses a token minted for `user` by a caller that does not hold every permission the user holds, for as long as the token would sign
 * them in with it, or for `owner` by another than `owner`. What the user holds changes at the end of each hold of theirs, so each is
 * judged at its last instant, and what they hold at the token's own end there.
 * @param writer Who mints.
 * @param user The user the token signs in.
 * @param expiresAt When the token expires, an ISO 8601 time; undefined for one that never does.
 */
export const mintJudged = (writer: GrantCaller, user: string, expiresAt: string | undefined) =>
  Effect.gen(function* () {
    const recorded = yield* recordedGrantsEverywhere;
    const now = yield* Clock.currentTimeMillis;
    const expiry = expiresAt === undefined ? null : Date.parse(expiresAt);
    const ends = recorded
      .flatMap((grant) => grant.subjects)
      .filter((subject) => subject.kind === 'User' && subject.name === user)
      .map(holdEndOf)
      .filter((end) => end !== null && (expiry === null || end < expiry));
    const judged = yield* Effect.forEach([...ends, expiry], (end) =>
      escalationUntil(writer, recorded, userGrantsOf(user, grantsAt(recorded, lastInstantOf(end, now))), [end]),
    );
    const escalation = judged.find((one) => one.decision === 'escalates') ?? { decision: 'within' };
    const verdict = credentialVerdictOf(writer, user, escalation);
    if (verdict.kind === 'allowed') return;
    return yield* new Forbidden({
      details: { kind: 'User', name: user, causes: [{ reason: verdict.reason }] },
      message:
        verdict.reason === 'OwnerCredential'
          ? 'only the user owner mints a token that signs in owner: sign in as owner, or mint the token for your own user. Nothing was minted.'
          : `a token for ${user} would grant more than you hold: bind yourself the roles ${user} holds first, for as long as they hold them, give the token an end no later than yours, or mint it as a user who holds them. Nothing was minted.`,
    });
  });

/**
 * Refuses the retirement of a token that signs in `owner` by another than `owner`. A token that is none is left to the retirement's 404.
 * @param writer Who retires.
 * @param name The token's name.
 */
export const retireJudged = (writer: GrantCaller, name: string) =>
  Effect.gen(function* () {
    const kept = (yield* (yield* TokenDoor).standing.list()).find((token) => token.name === name);
    if (kept === undefined) return;
    const verdict = credentialVerdictOf(writer, kept.user, { decision: 'within' });
    if (verdict.kind === 'allowed') return;
    return yield* new Forbidden({
      details: { kind: 'User', name: kept.user, causes: [{ reason: verdict.reason, field: `tokens[${name}]` }] },
      message: `the token ${name} signs in owner, and only owner retires it: sign in as owner to run nemia token rm ${name}. Nothing was retired.`,
    });
  });
