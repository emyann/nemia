/**
 * What the board offers the person for one kind of call no role granted (apps/web, src/lib/roles.ts, `grantOfferOf`), off the stats' row
 * of it (`Stats.ungranted`) and the roles and bindings of its scope as they read now:
 *
 * - `granted`: a rule of a role bound to the caller already covers the call (the person added it since it was recorded), so nothing is
 *   offered, and the row names that role;
 * - `add`: the call's rule added to a role the person wrote that is bound to the caller in the call's scope, one press each, so the rule
 *   added grants the call;
 * - `create`: where no such role is, a new role holding the one rule and a binding of it to the caller, both named for the caller: a
 *   Role and RoleBinding in the factory the call reached, where the caller acted in a factory; else a ClusterRole and a
 *   ClusterRoleBinding, the only binding that holds a caller of no factory (a store-wide token) or covers a call that reached none;
 * - `taken`: where that name is already a role's or a binding's of the scope, nothing, since a write would replace it whole.
 *
 * Who a binding holds, and where it reaches, is the api's judgement (packages/agent-orchestrator/src/role/grant.ts, proved by
 * packages/agent-orchestrator/contracts/role-grant.contract.ts), restated here for the board, which imports no package's code. A built-in
 * ClusterRole (view, edit, admin) is read-only and never offered. A rule that names some names, or is limited to the own run, is not
 * counted as covering the row, which counts the call over every name and run. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ResourceVerb, RoleRule, RoleSubject } from 'objects';

/** One kind of call no role granted, as the stats count it: who made it, where it ran, and the request, in a rule's words. */
export type UngrantedCall = {
  /** What the caller's token was minted for, and its name. */
  readonly subject: { readonly kind: 'Agent' | 'Step' | 'Program'; readonly name: string };
  /** The factory the caller acted in; null where none. */
  readonly factory: string | null;
  /** The workflow of the run the caller was in; null outside a run. */
  readonly workflow: string | null;
  /** The step of the run the caller was in; null outside a run. */
  readonly step: string | null;
  /** The verb the request asked. */
  readonly verb: ResourceVerb;
  /** The resource as a rule names it: `runs`, or `runs/retry` for a sub-resource. */
  readonly resource: string;
  /** The factory the request reached, which a RoleBinding must be in to cover it; null where it reached none. */
  readonly scope: string | null;
};

/** A role as the board reads it: its kind, name and namespace (null for a ClusterRole), whether it is built in, and its rules. */
export type HeldRole = {
  readonly kind: 'Role' | 'ClusterRole';
  readonly name: string;
  readonly namespace: string | null;
  readonly builtin: boolean;
  readonly rules: readonly RoleRule[];
};

/** A binding as the board reads it: its kind, name and namespace (null for a ClusterRoleBinding), the role it names and its subjects. */
export type HeldBinding = {
  readonly kind: 'RoleBinding' | 'ClusterRoleBinding';
  readonly name: string;
  readonly namespace: string | null;
  readonly roleRef: { readonly kind: 'Role' | 'ClusterRole'; readonly name: string };
  readonly subjects: readonly RoleSubject[];
};

/** A role by where it is written: its kind, name and namespace (null for a ClusterRole). */
export type RoleAt = { readonly kind: 'Role' | 'ClusterRole'; readonly name: string; readonly namespace: string | null };

/** What the row offers: already granted, and by which role; the roles to add the rule to; a new role and binding; or nothing. */
export type GrantOffer =
  | { readonly kind: 'granted'; readonly role: RoleAt }
  | { readonly kind: 'add'; readonly roles: readonly RoleAt[] }
  | { readonly kind: 'create'; readonly role: RoleAt; readonly binding: string; readonly subject: RoleSubject }
  | { readonly kind: 'taken'; readonly name: string };

/** Whether `subject`, a subject of a binding in `namespace`, is the caller of `call`: as the api's `isCaller` judges it. */
const holdsCaller = (subject: RoleSubject, namespace: string | null, call: UngrantedCall) => {
  const where = subject.namespace !== undefined ? subject.namespace : namespace;
  if (where !== null && where !== call.factory) return false;
  if (subject.kind === 'Agent') return call.subject.kind === 'Agent' && subject.name === call.subject.name;
  if (subject.kind === 'Program') return call.subject.kind === 'Program' && subject.name === call.subject.name;
  return call.subject.kind !== 'Program' && call.step !== null && call.step === subject.name && call.workflow === subject.workflow;
};

/** Whether `binding` names `role`: its kind and name, and for a Role, the binding's own namespace. */
const names = (binding: HeldBinding, role: HeldRole) =>
  binding.roleRef.kind === role.kind &&
  binding.roleRef.name === role.name &&
  (role.kind === 'ClusterRole' ? role.namespace === null : role.namespace === binding.namespace);

/** Whether `role` is bound to the caller of `call` by a binding that reaches the call's scope. */
const bound = (role: HeldRole, call: UngrantedCall, bindings: readonly HeldBinding[]) =>
  bindings.some(
    (b) =>
      names(b, role) &&
      (b.namespace === null || b.namespace === call.scope) &&
      b.subjects.some((subject) => holdsCaller(subject, b.namespace, call)),
  );

/** Whether `rule` covers the call over every name and run: its resource, its verb, no names and no own-run limit. */
const covers = (rule: RoleRule, call: UngrantedCall) =>
  rule.resources.includes(call.resource) && rule.verbs.includes(call.verb) && rule.resourceNames.length === 0 && rule.ownRun !== true;

/** Whether some role bound to the caller covers the call. */
const covered = (call: UngrantedCall, roles: readonly HeldRole[], bindings: readonly HeldBinding[]) =>
  roles.some((role) => bound(role, call, bindings) && role.rules.some((rule) => covers(rule, call)));

/** Whether some role the person wrote is bound to the caller. */
const editableBound = (call: UngrantedCall, roles: readonly HeldRole[], bindings: readonly HeldBinding[]) =>
  roles.some((role) => !role.builtin && bound(role, call, bindings));

/** The name a new role and binding take: `<workflow>.<step>` for a call made in a run, else the caller's own name. */
const freshName = (call: UngrantedCall) =>
  call.subject.kind !== 'Program' && call.workflow !== null && call.step !== null ? `${call.workflow}.${call.step}` : call.subject.name;

/**
 * Where a new role and binding are written: the factory the call reached, where the caller acted in a factory, since a RoleBinding there
 * holds it by naming its factory; else store-wide (null), since a caller that acted in no factory is held by a ClusterRoleBinding alone,
 * and a call that reached no factory is covered by one alone.
 */
const freshScope = (call: UngrantedCall) => (call.scope !== null && call.factory !== null ? call.scope : null);

/** Whether `name` is already a role's or a binding's where a new one would be written. */
const taken = (name: string, call: UngrantedCall, roles: readonly HeldRole[], bindings: readonly HeldBinding[]) =>
  roles.some(
    (r) => r.name === name && r.namespace === freshScope(call) && r.kind === (freshScope(call) === null ? 'ClusterRole' : 'Role'),
  ) ||
  bindings.some(
    (b) =>
      b.name === name &&
      b.namespace === freshScope(call) &&
      b.kind === (freshScope(call) === null ? 'ClusterRoleBinding' : 'RoleBinding'),
  );

/** Whether `at` is `role`'s place. */
const isAt = (at: RoleAt, role: HeldRole) => at.kind === role.kind && at.name === role.name && at.namespace === role.namespace;

const grantOfferSpec = spec<(call: UngrantedCall, roles: readonly HeldRole[], bindings: readonly HeldBinding[]) => GrantOffer>({
  ensures: {
    grantedExactlyWhereABoundRuleCovers: {
      description: 'The call reads as granted exactly where a rule of a role bound to its caller, in its scope, covers it',
      condition: ({ input: [call, roles, bindings], output }) => (output.kind === 'granted') === covered(call, roles, bindings),
    },
    grantedNamesTheRoleThatCovers: {
      description: 'A call read as granted names a role bound to its caller with a rule that covers it',
      condition: ({ input: [call, roles, bindings], output }) =>
        output.kind !== 'granted' ||
        roles.some((role) => isAt(output.role, role) && bound(role, call, bindings) && role.rules.some((rule) => covers(rule, call))),
    },
    addExactlyWhereAWrittenRoleIsBound: {
      description: 'Adding to a role is offered exactly where the call is not granted and a role the person wrote is bound to its caller',
      condition: ({ input: [call, roles, bindings], output }) =>
        (output.kind === 'add') === (!covered(call, roles, bindings) && editableBound(call, roles, bindings)),
    },
    addOffersEveryWrittenBoundRoleAndNoOther: {
      description: 'The roles offered are each a role the person wrote bound to the caller, and every such role is offered',
      condition: ({ input: [call, roles, bindings], output }) =>
        output.kind !== 'add' ||
        (output.roles.every((at) => roles.some((role) => isAt(at, role) && !role.builtin && bound(role, call, bindings))) &&
          roles.every((role) => role.builtin || !bound(role, call, bindings) || output.roles.some((at) => isAt(at, role)))),
    },
    createExactlyWhereTheNameIsFree: {
      description: 'A new role is offered exactly where no bound role grants or takes the rule, and its name is no role or binding of the scope',
      condition: ({ input: [call, roles, bindings], output }) =>
        (output.kind === 'create') ===
        (!covered(call, roles, bindings) && !editableBound(call, roles, bindings) && !taken(freshName(call), call, roles, bindings)),
    },
    createIsWrittenWhereItHoldsTheCaller: {
      description:
        "A new role and its binding take the caller's name, in the factory the call reached where the caller acted in a factory, else store-wide",
      condition: ({ input: [call], output }) =>
        output.kind !== 'create' ||
        (output.role.namespace === freshScope(call) &&
          output.role.kind === (freshScope(call) === null ? 'ClusterRole' : 'Role') &&
          output.role.name === freshName(call) &&
          output.binding === freshName(call)),
    },
    createBindsTheCaller: {
      description: 'The new binding names the caller, so the role it grants covers the call',
      condition: ({ input: [call], output }) => output.kind !== 'create' || holdsCaller(output.subject, freshScope(call), call),
    },
    takenNamesTheNameInTheWay: {
      description: 'Where nothing is offered, the row names the role or binding that already holds the name',
      condition: ({ input: [call, roles, bindings], output }) =>
        output.kind !== 'taken' || (output.name === freshName(call) && taken(output.name, call, roles, bindings)),
    },
  },
});

/** `grantOfferOf`'s type, which src/lib/roles.ts takes. */
export type GrantOfferOf = Implementation<typeof grantOfferSpec>;
