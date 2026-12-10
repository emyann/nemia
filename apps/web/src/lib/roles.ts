/**
 * What an ungranted call offers the person (`grantOfferOf`, proved by `contracts/grant-offer.contract.ts`), and the words and shapes the
 * Roles page draws it with: a rule's command words, a stats row as a call, and the roles and bindings joined as the contract reads them.
 * Pure.
 */
import { REQUEST_ATTRIBUTES, ruleResourceOf } from 'objects';
import type { ClusterRole, ClusterRoleBinding, ResourceVerb, Role, RoleBinding, RoleSubject, UngrantedRow } from 'objects';
import type {
  BoundGrant,
  BoundSubject,
  GrantOffer,
  GrantOfferOf,
  Place,
  RoleAt,
  UngrantedCall,
} from '../../contracts/grant-offer.contract.ts';

export type { GrantOffer, Place, RoleAt, UngrantedCall } from '../../contracts/grant-offer.contract.ts';

/** Whether `subject`, a subject of a binding in `namespace`, is the caller of `call`: as the api's `isCaller` judges it. */
const holdsCaller = (subject: BoundSubject, namespace: string | null, call: UngrantedCall) => {
  if (subject.kind === 'User') return false;
  const where = subject.namespace !== undefined ? subject.namespace : namespace;
  if (where !== null && where !== call.factory) return false;
  if (subject.kind === 'Agent') return call.subject.kind === 'Agent' && subject.name === call.subject.name;
  if (subject.kind === 'Program') return call.subject.kind === 'Program' && subject.name === call.subject.name;
  return call.subject.kind !== 'Program' && call.step !== null && call.step === subject.name && call.workflow === subject.workflow;
};

/** Whether `grant` holds the caller of `call`: one of its subjects is the caller. */
const holds = (grant: BoundGrant, call: UngrantedCall) => grant.subjects.some((subject) => holdsCaller(subject, grant.namespace, call));

/** Whether `grant`'s binding covers the call's scope: a ClusterRoleBinding every one, a RoleBinding its own. */
const inScope = (grant: BoundGrant, call: UngrantedCall) => grant.namespace === null || grant.namespace === call.scope;

/** Whether `rule` covers the call over every name and run: its resource, its verb, no names and no own-run limit. */
const covers = (rule: BoundGrant['rules'][number], call: UngrantedCall) =>
  rule.resources.includes(call.resource) && rule.verbs.includes(call.verb) && rule.resourceNames.length === 0 && rule.ownRun !== true;

/** Whether `grant` is a role the person wrote, bound to the caller where the call reached. */
const editable = (grant: BoundGrant, call: UngrantedCall) => !grant.builtin && holds(grant, call) && inScope(grant, call);

/** The name a new role and binding take: `<workflow>.<step>` for a call made in a run, else the caller's own name. */
const freshName = (call: UngrantedCall) =>
  call.subject.kind !== 'Program' && call.workflow !== null && call.step !== null ? call.workflow + '.' + call.step : call.subject.name;

/** Where a new role and binding are written: the factory the call reached where the caller acted in a factory, else store-wide (null). */
const freshScope = (call: UngrantedCall) => (call.scope !== null && call.factory !== null ? call.scope : null);

/** Whether `name` is already a role's or a binding's where a new one would be written. */
const taken = (name: string, call: UngrantedCall, places: readonly Place[]) =>
  places.some(
    (p) =>
      p.name === name &&
      p.namespace === freshScope(call) &&
      (freshScope(call) === null
        ? p.kind === 'ClusterRole' || p.kind === 'ClusterRoleBinding'
        : p.kind === 'Role' || p.kind === 'RoleBinding'),
  );

/** Whom the new binding names: the program, a run's step, else the agent; in its factory if that is not the binding's. */
const freshSubject = (call: UngrantedCall) => {
  const namespace = call.factory !== null && call.factory !== freshScope(call) ? { namespace: call.factory } : {};
  if (call.subject.kind === 'Program') return { kind: 'Program', name: call.subject.name, ...namespace } satisfies RoleSubject;
  if (call.workflow !== null && call.step !== null)
    return { kind: 'Step', workflow: call.workflow, name: call.step, ...namespace } satisfies RoleSubject;
  return { kind: 'Agent', name: call.subject.name, ...namespace } satisfies RoleSubject;
};

/** The places of the roles the person wrote that are bound to the caller where the call reached. */
const writtenRolesOf = (call: UngrantedCall, grants: readonly BoundGrant[]) =>
  grants.flatMap((grant) => (editable(grant, call) ? [grant.role] : []));

/**
 * What the call offers: granted where a rule of a role bound to its caller covers it, else the roles the person wrote that are bound to
 * the caller (the rule added to one), else a new role and binding named for the caller, else nothing where that name is taken.
 * @param call The call no role granted, as the stats count it.
 * @param grants Each binding with the role it names (`grantsOf`).
 * @param places Every role and binding of the scopes read (`placesOf`).
 */
export const grantOfferOf: GrantOfferOf = (call, grants, places) => {
  const covering = grants.find((grant) => holds(grant, call) && inScope(grant, call) && grant.rules.some((rule) => covers(rule, call)));
  if (covering !== undefined) return { kind: 'granted', role: covering.role };
  if (grants.some((grant) => editable(grant, call))) {
    return { kind: 'add', roles: writtenRolesOf(call, grants) };
  }
  const name = freshName(call);
  if (taken(name, call, places)) return { kind: 'taken', name };
  const scope = freshScope(call);
  return {
    kind: 'create',
    role: { kind: scope === null ? 'ClusterRole' : 'Role', name, namespace: scope },
    binding: name,
    subject: freshSubject(call),
  };
};

/** A role of the page: its kind, name, namespace (null: a ClusterRole), whether it is built in, and its rules. */
export type HeldRole = {
  readonly kind: 'Role' | 'ClusterRole';
  readonly name: string;
  readonly namespace: string | null;
  readonly builtin: boolean;
  readonly rules: BoundGrant['rules'];
};

/** A binding of the page: its kind, name, namespace (null: a ClusterRoleBinding), the role it names and its subjects. */
export type HeldBinding = {
  readonly kind: 'RoleBinding' | 'ClusterRoleBinding';
  readonly name: string;
  readonly namespace: string | null;
  readonly roleRef: { readonly kind: 'Role' | 'ClusterRole'; readonly name: string };
  readonly subjects: readonly RoleSubject[];
};

/**
 * A Role or a ClusterRole as the page holds it.
 * @param role The served role.
 */
export const heldRoleOf = (role: Role | ClusterRole) =>
  ({
    kind: role.kind,
    name: role.metadata.name,
    namespace: role.kind === 'Role' ? (role.metadata.namespace ?? null) : null,
    builtin: role.kind === 'ClusterRole' && role.status.origin === 'builtin',
    rules: role.spec.rules,
  }) satisfies HeldRole;

/**
 * A RoleBinding or a ClusterRoleBinding as the page holds it.
 * @param binding The served binding.
 */
export const heldBindingOf = (binding: RoleBinding | ClusterRoleBinding) =>
  ({
    kind: binding.kind,
    name: binding.metadata.name,
    namespace: binding.kind === 'RoleBinding' ? (binding.metadata.namespace ?? null) : null,
    roleRef: binding.spec.roleRef,
    subjects: binding.spec.subjects,
  }) satisfies HeldBinding;

/** A binding with its role as the board holds it: what the contract reads, and whether its subjects include the group of every caller. */
export type HeldGrant = BoundGrant & { readonly everyCaller: boolean };

/**
 * What the call offers, as the person sees it: granted where a binding to the group of every caller (`system:authenticated`, Nemia's
 * built-in `system:discovery`) holds a rule that covers it, else what the proved `grantOfferOf` answers of the bindings that name the
 * caller. The group is kept out of the proved judgement, whose subjects are an agent, a step or a program, so its laws stay proved.
 * @param call The call no role granted, as the stats count it.
 * @param grants Each binding with the role it names (`grantsOf`).
 * @param places Every role and binding of the scopes read (`placesOf`).
 */
export const grantOfferFor = (call: UngrantedCall, grants: readonly HeldGrant[], places: readonly Place[]) => {
  const everyone = grants.find((grant) => grant.everyCaller && inScope(grant, call) && grant.rules.some((rule) => covers(rule, call)));
  return everyone === undefined ? grantOfferOf(call, grants, places) : ({ kind: 'granted', role: everyone.role } satisfies GrantOffer);
};

/**
 * Each binding with the role it names, as the contract reads them: a RoleBinding names a Role of its own namespace or a ClusterRole; a
 * binding whose role is not among `roles` is left out.
 * @param roles Every role read.
 * @param bindings Every binding read.
 */
export const grantsOf = (roles: readonly HeldRole[], bindings: readonly HeldBinding[]) =>
  bindings.flatMap((binding) =>
    roles
      .filter(
        (role) =>
          role.kind === binding.roleRef.kind &&
          role.name === binding.roleRef.name &&
          (role.kind === 'ClusterRole' ? role.namespace === null : role.namespace === binding.namespace),
      )
      .map(
        (role) =>
          ({
            role: { kind: role.kind, name: role.name, namespace: role.namespace },
            builtin: role.builtin,
            rules: role.rules,
            namespace: binding.namespace,
            subjects: binding.subjects.filter((subject): subject is BoundSubject => subject.kind !== 'Group'),
            everyCaller: binding.subjects.some((subject) => subject.kind === 'Group' && subject.name === 'system:authenticated'),
          }) satisfies HeldGrant,
      ),
  );

/**
 * The place of every role and binding read.
 * @param roles Every role read.
 * @param bindings Every binding read.
 */
export const placesOf = (roles: readonly HeldRole[], bindings: readonly HeldBinding[]) =>
  [...roles, ...bindings].map((held) => ({ kind: held.kind, name: held.name, namespace: held.namespace }) satisfies Place);

/**
 * An ungranted row as the call the contract reads.
 * @param row The row of an ungranted call.
 */
export const ungrantedCallOf = (row: UngrantedRow) =>
  ({
    subject: row.subject,
    factory: row.factory,
    workflow: row.workflow,
    step: row.step,
    verb: row.request.verb,
    resource: ruleResourceOf(row.request),
    scope: row.request.factory,
  }) satisfies UngrantedCall;

/** A row's call in words, `get runs` or `create runs/retry`. */
const wordsOfRow = (row: UngrantedRow) =>
  `${row.request.verb} ${row.request.resource}${row.request.subresource === null ? '' : `/${row.request.subresource}`}`;

/**
 * The order the list of calls no role granted is drawn in: the most made first, then by the words of the call.
 * @param a A row of the list.
 * @param b Another row.
 */
export const ungrantedOrder = (a: UngrantedRow, b: UngrantedRow) => b.count - a.count || wordsOfRow(a).localeCompare(wordsOfRow(b));

/**
 * The command words that serve a rule's resource and verb, as the api's table gives them: each distinct, none for an endpoint with no
 * word. A `watch` is read as the `list` it goes with.
 * @param resource The rule's resource, `runs` or `runs/retry`.
 * @param verb The rule's verb.
 */
export const ruleCommandsOf = (resource: string, verb: ResourceVerb) => {
  const asked = verb === 'watch' ? 'list' : verb;
  const words = Object.values(REQUEST_ATTRIBUTES)
    .filter((a) => ruleResourceOf(a) === resource && a.verb === asked)
    .flatMap((a) => (a.command === null ? [] : [a.command]));
  return [...new Set(words)];
};

/**
 * A role's place as a key, for the offers that name it.
 * @param at The role's place.
 */
export const roleKey = (at: RoleAt) => `${at.kind}/${at.namespace ?? ''}/${at.name}`;
