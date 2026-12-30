/**
 * Whether the roles bound to a caller grant one request of the api (agent-orchestrator, src/role/grant.ts, `grantOf`), as Kubernetes'
 * RBAC authorizer judges one: a request's attributes (its verb, resource, sub-resource, the name it reaches, the factory it acts in and
 * the run it reaches), the caller, and every binding that could hold it, each with the rules of the role it names. Rules only add, so a
 * request is granted exactly where one rule of one binding that holds the caller covers it, and the answer names that binding, its role and
 * the rule. Nobody is granted but by a binding: the user `owner` holds everything by the built-in ClusterRoleBinding `system:owner`, which
 * binds `admin` to it, as Kubernetes binds `cluster-admin` to `system:masters`, and is judged here as any user is. A caller is a user,
 * signed in by a standing token, or a subject by what its session's token was minted for (`TokenSubject`): a session that runs as an
 * agent is its agent, and its step where it is a run's; a command node or a check with no agent its step alone; a program itself. A User
 * subject holds the user of its name, in every factory a binding naming it reaches, and no session; an Agent, Step or Program subject
 * holds no user. A subject's namespace, or else a RoleBinding's own, must be a session's factory; a ClusterRoleBinding's subject with none
 * holds the session in every factory. A store-wide session, in no factory (Nemia's), is held by a subject naming its agent with no
 * namespace, or a RoleBinding's own: a RoleBinding in a factory binds her there, and its scope keeps the grant to that factory. A
 * RoleBinding covers the requests in its factory; a ClusterRoleBinding every one. A rule covers a
 * request where it names its resource (`runs`, or `runs/retry` for a sub-resource) and its verb, names no names or the request's, and,
 * where it is limited to the caller's own run (`ownRun`), the request reaches that run, which a user, in no run, never does. The group of
 * every caller (`system:authenticated`, Kubernetes' group of the same name) holds every caller, user or session, in every factory.
 * Judging grants or refuses nothing: what an ungranted call becomes is `access-verdict.contract.ts`'s. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ResourceVerb, RoleRule, RoleSubject } from 'objects';
import type { TokenSubject } from './session-caller.contract.ts';

/**
 * A request as the judgement reads it, Kubernetes' request attributes: its verb, its resource and sub-resource (null for the resource
 * itself), the name it reaches (null: none, a list or a create), the factory it acts in (null: none, store-wide) and the run it reaches
 * (null: none).
 */
export type GrantRequest = {
  readonly verb: ResourceVerb;
  readonly resource: string;
  readonly subresource: string | null;
  readonly name: string | null;
  readonly factory: string | null;
  readonly run: string | null;
};

/**
 * Who calls, as the judgement reads it: a user by its name, store-wide and in no run; or a subject, by what its session's token was
 * minted for (`holds`), under its name (an agent's, a step's, a program's), in its factory (null: store-wide), and the run, step and
 * workflow its token was minted for (null: none).
 */
export type GrantCaller =
  | { readonly kind: 'user'; readonly name: string }
  | {
      readonly kind: 'subject';
      readonly holds: TokenSubject;
      readonly name: string;
      readonly factory: string | null;
      readonly run: string | null;
      readonly step: string | null;
      readonly workflow: string | null;
    };

/** A binding by its kind, name and namespace (null: store-wide): a RoleBinding or a ClusterRoleBinding, written or built in. */
export type GrantBinding = {
  readonly kind: 'RoleBinding' | 'ClusterRoleBinding';
  readonly name: string;
  readonly namespace: string | null;
};

/** A role by its kind and name. */
export type GrantRole = { readonly kind: 'Role' | 'ClusterRole'; readonly name: string };

/**
 * A subject of a binding as the judgement reads it: a user, an agent, a step, a program, or the group of every caller
 * (`system:authenticated`), which holds every caller in every factory: the built-in binding `system:discovery` grants health and
 * discovery through it.
 */
export type GrantSubject = RoleSubject;

/**
 * One binding as the judgement is handed it: the binding, its subjects, the role it names and that role's rules (none where it is gone).
 */
export type BoundGrant = {
  readonly binding: GrantBinding;
  readonly subjects: readonly GrantSubject[];
  readonly role: GrantRole;
  readonly rules: readonly RoleRule[];
};

/** What grants a request: one rule of the role one binding names. */
export type GrantBy = { readonly binding: GrantBinding; readonly role: GrantRole; readonly rule: RoleRule };

/** The judgement: granted, and by what; or ungranted, which no rule bound to the caller covers. */
export type GrantAnswer = { readonly decision: 'granted'; readonly by: GrantBy } | { readonly decision: 'ungranted' };

/** The resource a rule names for `request`: its resource, and `<resource>/<sub-resource>` where it has one. */
const resourceOf = (request: GrantRequest) =>
  request.subresource === null ? request.resource : request.resource + '/' + request.subresource;

/** The run `caller` is in: a session's, or none for a user. */
const runOf = (caller: GrantCaller) => (caller.kind === 'user' ? null : caller.run);

/**
 * Whether a session in no factory (`caller.factory` null: a store-wide session, Nemia's) is held where `subject` names its factory: by a
 * ClusterRoleBinding's subject that names none, as before; and by a RoleBinding's subject that names none or the binding's own, so a
 * RoleBinding in one factory binds a store-wide agent there, its grant kept to that factory by the binding's scope (`inScope`). A program
 * in no factory is a shared one that acts in a factory it does not serve, or in none (`program-acts.contract.ts`): no RoleBinding holds
 * it, since the factory that wrote one means its own program.
 */
const storeWideHeld = (subject: Exclude<GrantSubject, { kind: 'Group' | 'User' }>, binding: GrantBinding) =>
  subject.kind === 'Program'
    ? subject.namespace === undefined && binding.namespace === null
    : subject.namespace === undefined || (binding.namespace !== null && subject.namespace === binding.namespace);

/**
 * Whether `subject`, a subject of `binding`, is `caller`: the group of every caller is; a User subject is the user of its name and no
 * session; any other is a session whose token was minted for its kind, under its names, in the factory it names, else the binding's; a
 * store-wide session, in no factory, wherever `storeWideHeld` says.
 */
const isCaller = (subject: GrantSubject, binding: GrantBinding, caller: GrantCaller) => {
  if (subject.kind === 'Group') return subject.name === 'system:authenticated';
  if (subject.kind === 'User') return caller.kind === 'user' && subject.name === caller.name;
  if (caller.kind === 'user') return false;
  const namespace = subject.namespace !== undefined ? subject.namespace : binding.namespace;
  if (caller.factory === null ? !storeWideHeld(subject, binding) : namespace !== null && namespace !== caller.factory) return false;
  if (subject.kind === 'Agent') return caller.holds === 'agent' && subject.name === caller.name;
  if (subject.kind === 'Program') return caller.holds === 'program' && subject.name === caller.name;
  return caller.holds !== 'program' && caller.step !== null && caller.step === subject.name && caller.workflow === subject.workflow;
};

/** Whether `grant` holds `caller`: one of its subjects is the caller. */
const holds = (grant: BoundGrant, caller: GrantCaller) => grant.subjects.some((subject) => isCaller(subject, grant.binding, caller));

/** Whether `grant`'s binding covers `request`'s factory: a ClusterRoleBinding every one, a RoleBinding its own. */
const inScope = (grant: BoundGrant, request: GrantRequest) =>
  grant.binding.namespace === null || grant.binding.namespace === request.factory;

/**
 * Whether `rule` covers `request` of `caller`: its resource, its verb, its name where the rule names any, and its own run where limited.
 */
const covers = (rule: RoleRule, request: GrantRequest, caller: GrantCaller) => {
  const run = runOf(caller);
  return (
    rule.resources.includes(resourceOf(request)) &&
    rule.verbs.includes(request.verb) &&
    (rule.resourceNames.length === 0 || (request.name !== null && rule.resourceNames.includes(request.name))) &&
    (rule.ownRun !== true || (request.run !== null && run !== null && request.run === run))
  );
};

/** Whether some rule of some binding of `bound` that holds `caller` covers `request`. */
const anyGrants = (request: GrantRequest, caller: GrantCaller, bound: readonly BoundGrant[]) =>
  bound.some((grant) => holds(grant, caller) && inScope(grant, request) && grant.rules.some((rule) => covers(rule, request, caller)));

/** Whether two lists hold the same words in the same order. */
const sameWords = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((word, i) => word === b[i]);

/** Whether two rules say the same: the same resources, names and verbs, and the same limit to the caller's own run. */
const sameRule = (a: RoleRule, b: RoleRule) =>
  sameWords(a.resources, b.resources) &&
  sameWords(a.resourceNames, b.resourceNames) &&
  sameWords(a.verbs, b.verbs) &&
  a.ownRun === b.ownRun;

/** Whether `a` and `b` name one binding. */
const sameBinding = (a: GrantBinding, b: GrantBinding) => a.kind === b.kind && a.name === b.name && a.namespace === b.namespace;

const grantOfSpec = spec<(request: GrantRequest, caller: GrantCaller, bound: readonly BoundGrant[]) => GrantAnswer>({
  ensures: {
    aCoveringRuleGrants: {
      description:
        'A caller, user or session, is granted where a rule of a binding that holds it, in the binding’s scope, covers the request',
      condition: ({ input: [request, caller, bound], output }) => !anyGrants(request, caller, bound) || output.decision === 'granted',
    },
    aRoleBindingBindsAStoreWideAgentInItsFactory: {
      description:
        'A store-wide session (in no factory) is granted where a RoleBinding of the request’s factory names its agent, with no namespace, and a rule of its role covers the request',
      condition: ({ input: [request, caller, bound], output }) =>
        caller.kind === 'user' ||
        caller.factory !== null ||
        caller.holds !== 'agent' ||
        !bound.some(
          (grant) =>
            grant.binding.kind === 'RoleBinding' &&
            grant.binding.namespace !== null &&
            grant.binding.namespace === request.factory &&
            grant.subjects.some((s) => s.kind === 'Agent' && s.name === caller.name && s.namespace === undefined) &&
            grant.rules.some((rule) => covers(rule, request, caller)),
        ) ||
        output.decision === 'granted',
    },
    noRoleBindingHoldsAProgramOutsideItsFactories: {
      description:
        'A program in no factory (a shared one, acting where it does not serve) is granted by no RoleBinding, but where one binds every caller',
      condition: ({ input: [, caller, bound], output }) =>
        caller.kind === 'user' ||
        caller.holds !== 'program' ||
        caller.factory !== null ||
        output.decision === 'ungranted' ||
        output.by.binding.namespace === null ||
        bound.some((grant) => sameBinding(grant.binding, output.by.binding) && grant.subjects.some((s) => s.kind === 'Group')),
    },
    noCoveringRuleIsUngranted: {
      description: 'A caller no rule bound to it covers is ungranted, the owner as any other: rules only add, and nothing else grants',
      condition: ({ input: [request, caller, bound], output }) => anyGrants(request, caller, bound) || output.decision === 'ungranted',
    },
    theGrantNamedGrants: {
      description:
        'The binding a caller is granted by is one of those handed, it holds the caller in the request’s scope, and the rule named is one of that role’s and covers the request',
      condition: ({ input: [request, caller, bound], output }) =>
        output.decision === 'ungranted' ||
        bound.some(
          (grant) =>
            sameBinding(grant.binding, output.by.binding) &&
            grant.role.kind === output.by.role.kind &&
            grant.role.name === output.by.role.name &&
            holds(grant, caller) &&
            inScope(grant, request) &&
            grant.rules.some((rule) => sameRule(rule, output.by.rule) && covers(rule, request, caller)),
        ),
    },
  },
});

/** `grantOf`'s type, which `src/role/grant.ts` takes: whether the roles bound to a caller grant a request, and by what. */
export type GrantOf = Implementation<typeof grantOfSpec>;

/** What a request is before it names an object, a factory or a run: its verb, its resource and its sub-resource (null for none). */
export type GrantReach = Pick<GrantRequest, 'verb' | 'resource' | 'subresource'>;

/**
 * Whether some rule of some binding that holds `caller` names `reach`'s resource and verb, in any factory and of any name: a rule limited
 * to its holder's own run counts for a session alone, since a user is in no run.
 */
const reachedBy = (reach: GrantReach, caller: GrantCaller, bound: readonly BoundGrant[]) =>
  bound.some(
    (grant) =>
      holds(grant, caller) &&
      grant.rules.some(
        (rule) =>
          rule.resources.includes(resourceOf({ ...reach, name: null, factory: null, run: null })) &&
          rule.verbs.includes(reach.verb) &&
          (rule.ownRun !== true || caller.kind === 'subject'),
      ),
  );

const grantedSomewhereSpec = spec<(reach: GrantReach, caller: GrantCaller, bound: readonly BoundGrant[]) => boolean>({
  ensures: {
    exactlyWhereARuleReachesIt: {
      description:
        'A verb on a resource is granted somewhere exactly where a rule of a binding that holds the caller names both, in any factory and of any name, a rule limited to its own run never for a user',
      condition: ({ input: [reach, caller, bound], output }) => output === reachedBy(reach, caller, bound),
    },
  },
});

/**
 * `grantedSomewhere`'s type, which `src/role/grant.ts` takes: whether the roles bound to a caller grant a verb on a resource in some
 * factory or store-wide, as Kubernetes' SelfSubjectRulesReview lists what a caller may do; what the MCP port lists its tools by.
 */
export type GrantedSomewhere = Implementation<typeof grantedSomewhereSpec>;
