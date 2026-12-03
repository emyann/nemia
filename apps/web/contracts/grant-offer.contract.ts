/**
 * What the board offers the person for one kind of call no role granted (apps/web, src/lib/roles.ts, `grantOfferOf`), off the stats' row
 * of it (`Stats.ungranted`) and the roles and bindings of its scope as they read now:
 *
 * - `granted`: a rule of a role bound to the caller already covers the call (the person added it since it was recorded), so nothing is
 *   offered, and the row names that role;
 * - `add`: the call's rule added to a role the person wrote that is bound to the caller in the call's scope, one press each;
 * - `create`: where no such role is, a new role holding the one rule and a binding of it to the caller, both named for the caller: a
 *   Role and RoleBinding in the factory the call reached, where the caller acted in a factory; else a ClusterRole and a
 *   ClusterRoleBinding, the only binding that holds a caller of no factory (a store-wide token) or covers a call that reached none;
 * - `taken`: where that name is already a role's or a binding's of the scope, nothing, since a write would replace it whole.
 *
 * The roles and bindings are handed joined, as the api's judgement is handed them (`role-grant.contract.ts`): one grant for each binding
 * and the role it names, and the place of every role and binding, for the name a new one would take. Who a binding holds, and where it
 * reaches, is the api's judgement (packages/agent-orchestrator/src/role/grant.ts, proved by
 * packages/agent-orchestrator/contracts/role-grant.contract.ts), restated here for the board, which imports no package's code. A built-in
 * ClusterRole (view, edit, admin) is read-only and never offered. A rule that names some names, or is limited to the own run, is not
 * counted as covering the row, which counts the call over every name and run. A call of a Step has the workflow and the step of its run (a
 * token minted for a step names both), which `requires` says, since no subject of a binding holds a step that names none. Pure.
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

/** A role by where it is written: its kind, name and namespace (null for a ClusterRole). */
export type RoleAt = { readonly kind: 'Role' | 'ClusterRole'; readonly name: string; readonly namespace: string | null };

/** A role or a binding by where it is written: its kind, name and namespace (null for a ClusterRole and a ClusterRoleBinding). */
export type Place = {
  readonly kind: 'Role' | 'ClusterRole' | 'RoleBinding' | 'ClusterRoleBinding';
  readonly name: string;
  readonly namespace: string | null;
};

/**
 * The group every caller of the api is in, Kubernetes' `system:authenticated`, which the built-in binding `system:discovery` names: it holds
 * every caller, as the api's judgement reads it.
 */
export type EveryCaller = { readonly kind: 'Group'; readonly name: 'system:authenticated' };

/** A subject of a binding as the board reads it: an agent, a step, a program, or the group of every caller. */
export type BoundSubject = RoleSubject | EveryCaller;

/**
 * One binding with the role it names: where the role is and whether it is built in (read-only), its rules, the binding's own namespace
 * (null: a ClusterRoleBinding, store-wide) and its subjects.
 */
export type BoundGrant = {
  readonly role: RoleAt;
  readonly builtin: boolean;
  readonly rules: readonly RoleRule[];
  readonly namespace: string | null;
  readonly subjects: readonly BoundSubject[];
};

/** What the row offers: already granted, and by which role; the roles to add the rule to; a new role and binding; or nothing. */
export type GrantOffer =
  | { readonly kind: 'granted'; readonly role: RoleAt }
  | { readonly kind: 'add'; readonly roles: readonly RoleAt[] }
  | { readonly kind: 'create'; readonly role: RoleAt; readonly binding: string; readonly subject: RoleSubject }
  | { readonly kind: 'taken'; readonly name: string };

/**
 * Whether `subject`, a subject of a binding in `namespace`, is the caller of `call`: as the api's `isCaller` judges it, the group of every
 * caller holding every one.
 */
const holdsCaller = (subject: BoundSubject, namespace: string | null, call: UngrantedCall) => {
  if (subject.kind === 'Group') return subject.name === 'system:authenticated';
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
const covers = (rule: RoleRule, call: UngrantedCall) =>
  rule.resources.includes(call.resource) && rule.verbs.includes(call.verb) && rule.resourceNames.length === 0 && rule.ownRun !== true;

/** Whether some rule of some binding that holds the caller, in the call's scope, covers the call. */
const covered = (call: UngrantedCall, grants: readonly BoundGrant[]) =>
  grants.some((grant) => holds(grant, call) && inScope(grant, call) && grant.rules.some((rule) => covers(rule, call)));

/** Whether `grant` is a role the person wrote, bound to the caller where the call reached. */
const editable = (grant: BoundGrant, call: UngrantedCall) => !grant.builtin && holds(grant, call) && inScope(grant, call);

/** Whether some role the person wrote is bound to the caller. */
const editableBound = (call: UngrantedCall, grants: readonly BoundGrant[]) => grants.some((grant) => editable(grant, call));

/** The name a new role and binding take: `<workflow>.<step>` for a call made in a run, else the caller's own name. */
const freshName = (call: UngrantedCall) =>
  call.subject.kind !== 'Program' && call.workflow !== null && call.step !== null ? call.workflow + '.' + call.step : call.subject.name;

/**
 * Where a new role and binding are written: the factory the call reached, where the caller acted in a factory, since a RoleBinding there
 * holds it by naming its factory; else store-wide (null), since a caller that acted in no factory is held by a ClusterRoleBinding alone,
 * and a call that reached no factory is covered by one alone.
 */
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

/** Whether `at` is `role`'s place. */
const isAt = (at: RoleAt, role: RoleAt) => at.kind === role.kind && at.name === role.name && at.namespace === role.namespace;

const grantOfferSpec = spec<(call: UngrantedCall, grants: readonly BoundGrant[], places: readonly Place[]) => GrantOffer>({
  requires: ({ input: [call] }) => call.subject.kind !== 'Step' || (call.workflow !== null && call.step !== null),
  ensures: {
    grantedWhereABoundRuleCovers: {
      description: 'A call is read as granted where a rule of a role bound to its caller, in its scope, covers it',
      condition: ({ input: [call, grants], output }) => !covered(call, grants) || output.kind === 'granted',
    },
    grantedOnlyWhereABoundRuleCovers: {
      description: 'A call is read as granted only where a rule of a role bound to its caller, in its scope, covers it',
      condition: ({ input: [call, grants], output }) => output.kind !== 'granted' || covered(call, grants),
    },
    grantedNamesTheRoleThatCovers: {
      description: 'A call read as granted names a role bound to its caller with a rule that covers it',
      condition: ({ input: [call, grants], output }) =>
        output.kind !== 'granted' ||
        grants.some(
          (grant) =>
            isAt(output.role, grant.role) && holds(grant, call) && inScope(grant, call) && grant.rules.some((rule) => covers(rule, call)),
        ),
    },
    addWhereAWrittenRoleIsBound: {
      description: 'Adding to a role is offered where the call is not granted and a role the person wrote is bound to its caller',
      condition: ({ input: [call, grants], output }) => covered(call, grants) || !editableBound(call, grants) || output.kind === 'add',
    },
    addOnlyWhereAWrittenRoleIsBound: {
      description: 'Adding to a role is offered only where the call is not granted and a role the person wrote is bound to its caller',
      condition: ({ input: [call, grants], output }) => output.kind !== 'add' || (!covered(call, grants) && editableBound(call, grants)),
    },
    addOffersOnlyWrittenBoundRoles: {
      description: 'Each role offered is one the person wrote, bound to the caller where the call reached',
      condition: ({ input: [call, grants], output }) =>
        output.kind !== 'add' || output.roles.every((at) => grants.some((grant) => editable(grant, call) && isAt(at, grant.role))),
    },
    addOffersARole: {
      description: 'Adding to a role offers at least one role',
      condition: ({ output }) => output.kind !== 'add' || output.roles.length > 0,
    },
    createWhereTheNameIsFree: {
      description: 'A new role is offered where no bound role grants or takes the rule, and its name is no role or binding of the scope',
      condition: ({ input: [call, grants, places], output }) =>
        covered(call, grants) || editableBound(call, grants) || taken(freshName(call), call, places) || output.kind === 'create',
    },
    createOnlyWhereTheNameIsFree: {
      description:
        'A new role is offered only where no bound role grants or takes the rule, and its name is no role or binding of the scope',
      condition: ({ input: [call, grants, places], output }) =>
        output.kind !== 'create' || (!covered(call, grants) && !editableBound(call, grants) && !taken(freshName(call), call, places)),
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
    takenWhereTheNameIsInTheWay: {
      description: 'Where nothing is offered, the row names the role or binding that already holds the name',
      condition: ({ input: [call, , places], output }) =>
        output.kind !== 'taken' || (output.name === freshName(call) && taken(output.name, call, places)),
    },
    takenWhereNothingElseIsOffered: {
      description: 'Where no bound role grants or takes the rule and the name is in the way, nothing is offered',
      condition: ({ input: [call, grants, places], output }) =>
        covered(call, grants) || editableBound(call, grants) || !taken(freshName(call), call, places) || output.kind === 'taken',
    },
  },
});

/** `grantOfferOf`'s type, which src/lib/roles.ts takes. */
export type GrantOfferOf = Implementation<typeof grantOfferSpec>;
