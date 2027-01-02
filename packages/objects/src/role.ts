/**
 * Roles and their bindings, Kubernetes' RBAC as Nemia serves it before anything judges a request: a `Role` and a `RoleBinding` in a
 * factory's namespace, a `ClusterRole` and a `ClusterRoleBinding` store-wide, four kinds because a Kubernetes object is either namespaced
 * or not, and discovery says each kind's scope. A role is rules, which only add: there is no deny. A binding names a role (`roleRef`) and
 * its subjects, each an agent, one step of a workflow, or a program. Written by the person alone; Nemia ships three ClusterRoles for
 * people, `view`, `edit` and `admin`, served read-only. `admin` grants every request but one: answering a gate that names a role, which a
 * rule on `gates/answer` grants by the role's name (`GATE_RESOURCES`). Four more, read-only too, each grant that permission for one act
 * `admin` does not give a user: `own-proposals`, `wider-access`, `unvouched-code` and `factory-instruction`.
 *
 * Beside each, its list and the body a write is sent. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { RULE_VOCABULARY } from './request-attributes.ts';
import { RESOURCE_VERBS, ROLE_ORIGINS, ROLE_REF_KINDS } from './words.ts';

/** An ISO 8601 time to the minute or finer, with its zone. */
const ZONED_TIME = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** Whether `written` is a time that reads: one of `ZONED_TIME`, on a day its month has. */
const isZonedTime = (written: string) => {
  const day = ZONED_TIME.exec(written)?.[1];
  if (day === undefined || Number.isNaN(Date.parse(written))) return false;
  const midnight = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(midnight.getTime()) && midnight.toISOString().startsWith(day);
};

/** The resources a rule may name, each with its verbs. */
const RESOURCES = new Map(RULE_VOCABULARY.map((entry) => [entry.resource, entry.verbs]));

/**
 * Why a rule is refused, or true where it is whole: a resource the api does not serve, a verb none of its resources take, `ownRun` off
 * a run.
 */
const ruleRefusal = (rule: { readonly resources: readonly string[]; readonly verbs: readonly string[]; readonly ownRun?: boolean }) => {
  const unknown = rule.resources.filter((resource) => !RESOURCES.has(resource));
  if (unknown.length > 0)
    return `a rule names only the resources the api serves, each written as \`<resource>\` or \`<resource>/<sub-resource>\` (\`runs/retry\`); ${unknown.join(', ')} is none of them: read GET /api for the resources, and name them.`;
  const idle = rule.verbs.filter((verb) => !rule.resources.some((resource) => RESOURCES.get(resource)?.some((v) => v === verb)));
  if (idle.length > 0)
    return `the verb ${idle.join(', ')} is none that any resource of the rule takes, so it would grant nothing: name a verb its resources take.`;
  if (rule.ownRun === true && !rule.resources.every((resource) => resource === 'runs' || resource.startsWith('runs/')))
    return "ownRun limits a rule to the caller's own run, so it names runs and their sub-resources alone: take ownRun out, or name only runs.";
  return true;
};

/**
 * One grant: the resources (`runs`, `runs/retry`, …), the names among them (every name where empty), and the verbs, Kubernetes' PolicyRule.
 * Where it departs from Kubernetes: no `*`, each resource is named and the object refuses one the api does not serve, or a verb none of its
 * resources take, when it is written; an action is a sub-resource, written as Kubernetes writes one (`create` on `runs/retry`); and
 * `ownRun`, which Kubernetes has no equivalent of, limits the rule to the run the caller is a step of.
 */
export const RoleRule = Schema.Struct({
  resources: Schema.Array(Schema.String).annotate({
    description: 'The resources the rule covers, each named as the api names it: runs, or runs/retry for an action of a run.',
  }),
  resourceNames: Schema.Array(Schema.String).annotate({ description: 'The names among the resources it covers; every name where empty.' }),
  verbs: Schema.Array(Schema.Literals(RESOURCE_VERBS)).annotate({
    description: "The verbs it grants, Kubernetes' get, list, watch, create, update, patch and delete.",
  }),
  ownRun: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        "Limits the rule to the caller's own run, for the resources of runs. Kubernetes has no such limit; it is Nemia's, since a step acts on the run it is part of.",
    }),
  ),
})
  .annotate({
    description: 'One grant of a role: the resources, the names among them, the verbs, and whether it is limited to the own run.',
  })
  .check(Schema.makeFilter((rule) => ruleRefusal(rule)));
export type RoleRule = typeof RoleRule.Type;

/** What a role grants: its rules. Rules only add; there is no deny rule. */
export const RoleSpec = Schema.Struct({
  rules: Schema.Array(RoleRule).annotate({ description: 'Its rules, each a grant; they only add, and none denies.' }),
}).annotate({ description: 'What a role grants: its rules, which only add.' });
export type RoleSpec = typeof RoleSpec.Type;

/**
 * Who wrote a Role, a RoleBinding or a ClusterRoleBinding: `user`, the person, by a write or an approved proposal; `template`, the
 * factory's template, kept from the factory's tree and changed only there. A ClusterRoleBinding of a template also names its factory.
 */
export const RoleStatus = Schema.Struct({
  origin: Schema.Literals(['user', 'template'] as const).annotate({
    description:
      "Who wrote the object: user, the person, who changes it by a write or an approved proposal; or template, the factory's template, which keeps it from the factory's tree, where it is changed.",
  }),
  factory: Schema.optionalKey(
    Schema.String.annotate({
      description: 'On a ClusterRoleBinding of a template: the factory whose tree ships it and whose subjects it grants.',
    }),
  ),
}).annotate({
  description: 'Who wrote a Role, a RoleBinding or a ClusterRoleBinding, and for a template ClusterRoleBinding which factory keeps it.',
});
export type RoleStatus = typeof RoleStatus.Type;

/**
 * Where a ClusterRoleBinding comes from: a RoleStatus's `user` or `template`, or `builtin`, one of Nemia's own (`system:discovery`),
 * served read-only.
 */
export const ClusterRoleBindingStatus = Schema.Struct({
  origin: Schema.Literals(ROLE_ORIGINS).annotate({
    description:
      "Who wrote the object: user, the person; template, the factory's template, which keeps it from the factory's tree; or builtin, one of Nemia's own bindings, served read-only.",
  }),
  factory: Schema.optionalKey(
    Schema.String.annotate({
      description: 'On a ClusterRoleBinding of a template: the factory whose tree ships it and whose subjects it grants.',
    }),
  ),
}).annotate({ description: 'Who wrote a ClusterRoleBinding, and for a template one which factory keeps it.' });
export type ClusterRoleBindingStatus = typeof ClusterRoleBindingStatus.Type;

/** A role in a factory's namespace. */
export const Role = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Role').annotate({ description: "What the object is: a Role, rules granted within one factory's namespace." }),
  metadata: ObjectMeta,
  spec: RoleSpec,
  status: RoleStatus,
});
export type Role = typeof Role.Type;

/** A page of a factory's roles. */
export const RoleList = listOf('Role', Role);
export type RoleList = typeof RoleList.Type;

/**
 * Where a ClusterRole comes from: `builtin`, one of Nemia's, read-only; `user`, written by the person; or `template`, shipped by the
 * template of a factory. Nemia's three are the only ones a template cannot ship, so it is `builtin` or `user` in practice.
 */
export const ClusterRoleStatus = Schema.Struct({
  origin: Schema.Literals(ROLE_ORIGINS).annotate({
    description:
      "Where the role comes from: builtin, one of Nemia's own (view, edit, admin, and the four that hand on what admin does not give: own-proposals, wider-access, unvouched-code, factory-instruction), served read-only; user, written by the person; or template, shipped by a factory's template.",
  }),
}).annotate({ description: 'Where a ClusterRole comes from.' });
export type ClusterRoleStatus = typeof ClusterRoleStatus.Type;

/** A role store-wide, not held by a namespace. */
export const ClusterRole = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('ClusterRole').annotate({ description: 'What the object is: a ClusterRole, rules granted store-wide.' }),
  metadata: ObjectMeta,
  spec: RoleSpec,
  status: ClusterRoleStatus,
});
export type ClusterRole = typeof ClusterRole.Type;

/** A page of the store-wide roles. */
export const ClusterRoleList = listOf('ClusterRole', ClusterRole);
export type ClusterRoleList = typeof ClusterRoleList.Type;

/**
 * The name of the user that holds everything: an in-process program is this user, and so is any standing token minted for it. Its power
 * is the built-in ClusterRoleBinding `system:owner`, which binds `admin` to it, as Kubernetes binds `cluster-admin` to `system:masters`,
 * and beside it `system:gates`, which lets it answer every gate that names a role, since `admin` does not, and holds with it the four
 * roles for what `admin` leaves out.
 */
export const OWNER_USER = 'owner';

const SubjectNamespace = Schema.optionalKey(
  Schema.String.annotate({
    description:
      "The factory the subject is in; absent in a ClusterRoleBinding, it means that subject in every factory, and in a RoleBinding the binding's own.",
  }),
);

/**
 * Who a binding grants to: a user, an agent, one step of a workflow, a program, or the group of every caller (`system:authenticated`, which
 * Kubernetes' `system:discovery` is bound to). Where it departs from Kubernetes' subjects (User, Group, ServiceAccount): Nemia has no
 * ServiceAccount, its User is a name a standing token proves (no stored object), its one Group is that of every caller, a subject
 * names no namespace where the binding's scope says it, and a User's hold may end (`expiresAt`, a standing token's word), where Kubernetes'
 * subjects never do: a role is handed to a person for a while, and one binding names several, each until their own time.
 */
export const RoleSubject = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('Agent').annotate({ description: 'An agent.' }),
    name: Schema.String.annotate({ description: "The agent's name." }),
    namespace: SubjectNamespace,
  }),
  Schema.Struct({
    kind: Schema.Literal('Step').annotate({ description: 'One step of a workflow.' }),
    workflow: Schema.String.annotate({ description: "The step's workflow." }),
    name: Schema.String.annotate({ description: "The step's name in the workflow." }),
    namespace: SubjectNamespace,
  }),
  Schema.Struct({
    kind: Schema.Literal('Program').annotate({ description: 'A program of a factory.' }),
    name: Schema.String.annotate({ description: "The program's name." }),
    namespace: SubjectNamespace,
  }),
  Schema.Struct({
    kind: Schema.Literal('User').annotate({ description: 'A user, by the name a standing token signs in.' }),
    name: Schema.String.annotate({ description: "The user's name." }),
    expiresAt: Schema.optionalKey(
      Schema.String.annotate({
        description:
          "When the user's hold of the role ends, an ISO 8601 time with its zone: from then on this binding grants them nothing. Absent, it lasts until taken back.",
      }).check(
        Schema.makeFilter(
          (written) =>
            isZonedTime(written) || 'expiresAt is an ISO 8601 time with its zone, as 2026-12-31T18:00:00Z: write one, or leave it out.',
        ),
      ),
    ),
  }),
  Schema.Struct({
    kind: Schema.Literal('Group').annotate({ description: 'A group of callers.' }),
    name: Schema.Literal('system:authenticated').annotate({
      description: 'The group of every caller of the api, as Kubernetes names its group of every authenticated user.',
    }),
  }),
]).annotate({ description: 'Who a binding grants to: a user, an agent, one step of a workflow, a program, or the group of every caller.' });
export type RoleSubject = typeof RoleSubject.Type;

const roleRefOf = <const Kinds extends readonly ['Role', 'ClusterRole'] | readonly ['ClusterRole']>(kinds: Kinds) =>
  Schema.Struct({
    kind: Schema.Literals(kinds).annotate({ description: "What it names: a Role of the binding's namespace, or a ClusterRole." }),
    name: Schema.String.annotate({ description: "The role's name." }),
  }).annotate({
    description:
      'The role a binding grants. Where it departs from Kubernetes: the person may change it on a write, since only the person writes a binding.',
  });

/** The role a RoleBinding grants: a Role of its namespace, or a ClusterRole bound within it. */
export const RoleRef = roleRefOf(ROLE_REF_KINDS);
export type RoleRef = typeof RoleRef.Type;

/** What a RoleBinding says: the role it grants and to whom. */
export const RoleBindingSpec = Schema.Struct({
  roleRef: RoleRef,
  subjects: Schema.Array(RoleSubject).annotate({ description: 'Who the role is granted to.' }),
}).annotate({ description: 'What a binding says: the role it grants and to whom.' });
export type RoleBindingSpec = typeof RoleBindingSpec.Type;

/** What a ClusterRoleBinding says: a ClusterRole, granted store-wide. */
export const ClusterRoleBindingSpec = Schema.Struct({
  roleRef: roleRefOf(['ClusterRole'] as const),
  subjects: Schema.Array(RoleSubject).annotate({
    description: 'Who the ClusterRole is granted to, in every factory a subject names none.',
  }),
}).annotate({ description: 'What a ClusterRoleBinding says: the ClusterRole it grants store-wide and to whom.' });
export type ClusterRoleBindingSpec = typeof ClusterRoleBindingSpec.Type;

/**
 * Where a RoleBinding comes from: a RoleStatus's `user` or `template`, or `builtin`, one of Nemia's own in each factory
 * (`system:stats-review`, `system:instructions-review`), served read-only.
 */
const RoleBindingStatus = Schema.Struct({
  origin: Schema.Literals(ROLE_ORIGINS).annotate({
    description:
      "Who wrote the object: user, the person; template, the factory's template, which keeps it from the factory's tree; or builtin, one of Nemia's own bindings in the factory, served read-only.",
  }),
  factory: Schema.optionalKey(
    Schema.String.annotate({
      description: 'On a binding of a template: the factory whose tree ships it.',
    }),
  ),
}).annotate({ description: 'Who wrote a RoleBinding.' });

/** A RoleBinding in a factory's namespace. */
export const RoleBinding = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('RoleBinding').annotate({ description: 'What the object is: a RoleBinding, a role granted within one factory.' }),
  metadata: ObjectMeta,
  spec: RoleBindingSpec,
  status: RoleBindingStatus,
});
export type RoleBinding = typeof RoleBinding.Type;

/** A page of a factory's role bindings. */
export const RoleBindingList = listOf('RoleBinding', RoleBinding);
export type RoleBindingList = typeof RoleBindingList.Type;

/** A ClusterRoleBinding, store-wide. */
export const ClusterRoleBinding = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('ClusterRoleBinding').annotate({
    description: 'What the object is: a ClusterRoleBinding, a ClusterRole granted store-wide.',
  }),
  metadata: ObjectMeta,
  spec: ClusterRoleBindingSpec,
  status: ClusterRoleBindingStatus,
});
export type ClusterRoleBinding = typeof ClusterRoleBinding.Type;

/** A page of the ClusterRoleBindings. */
export const ClusterRoleBindingList = listOf('ClusterRoleBinding', ClusterRoleBinding);
export type ClusterRoleBindingList = typeof ClusterRoleBindingList.Type;
