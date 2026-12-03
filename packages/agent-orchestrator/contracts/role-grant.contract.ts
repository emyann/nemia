/**
 * Whether the roles bound to a caller grant one request of the api (agent-orchestrator, src/role/grant.ts, `grantOf`), as Kubernetes'
 * RBAC authorizer judges one: a request's attributes (its verb, resource, sub-resource, the name it reaches, the factory it acts in and
 * the run it reaches), the caller, and every binding that could hold it, each with the rules of the role it names. Rules only add, so a
 * request is granted exactly where one rule of one binding that holds the caller covers it, and the answer names that binding, its role and
 * the rule. The person is granted everything, as the built-in `admin` holds them, with no binding object: Kubernetes' `system:masters`,
 * bound to `cluster-admin` by the server itself. A caller's subjects, by what its token was minted for (`TokenSubject`): a session
 * that runs as an agent is its agent, and its step where it is a run's; a command node or a check with no agent its step alone; a
 * program itself. A subject's namespace, or else a RoleBinding's own, must be the caller's factory; a ClusterRoleBinding's subject with
 * none holds the caller in every factory. A RoleBinding covers the requests in its factory; a ClusterRoleBinding every one. A rule covers a
 * request where it names its resource (`runs`, or `runs/retry` for a sub-resource) and its verb, names no names or the request's, and,
 * where it is limited to the caller's own run (`ownRun`), the request reaches that run. A subject that is the group of every caller
 * (`system:authenticated`, Kubernetes' group of the same name) holds every subject caller in every factory. Judging grants or refuses
 * nothing: what an ungranted call becomes, recorded or refused, is the factory's access mode's (`access-verdict.contract.ts`). Pure.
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
 * Who calls, as the judgement reads it: the person; or a subject, by what its token was minted for (`holds`), under its name (an agent's,
 * a step's, a program's), in its factory (null: store-wide), and the run, step and workflow its token was minted for (null: none).
 */
export type GrantCaller =
  | { readonly kind: 'person' }
  | {
      readonly kind: 'subject';
      readonly holds: TokenSubject;
      readonly name: string;
      readonly factory: string | null;
      readonly run: string | null;
      readonly step: string | null;
      readonly workflow: string | null;
    };

/**
 * A binding by its kind, name and namespace (null: store-wide): a RoleBinding, a ClusterRoleBinding, or a standing token, by its name,
 * which binds the roles it holds to the agent it was minted for, in the factory it is bound to (`token-grants.contract.ts`).
 */
export type GrantBinding = {
  readonly kind: 'RoleBinding' | 'ClusterRoleBinding' | 'Token';
  readonly name: string;
  readonly namespace: string | null;
};

/** A role by its kind and name. */
export type GrantRole = { readonly kind: 'Role' | 'ClusterRole'; readonly name: string };

/**
 * A subject of a binding as the judgement reads it: an agent, a step, a program, or the group of every caller (`system:authenticated`,
 * Kubernetes' group of the same name), which holds every subject caller, in every factory: the built-in binding `system:discovery`
 * grants health and discovery through it.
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

/** What grants a request: the person, as the built-in `admin` holds them; or one rule of the role one binding names. */
export type GrantBy =
  | { readonly kind: 'person' }
  | { readonly kind: 'binding'; readonly binding: GrantBinding; readonly role: GrantRole; readonly rule: RoleRule };

/** The judgement: granted, and by what; or ungranted, which no rule bound to the caller covers. */
export type GrantAnswer = { readonly decision: 'granted'; readonly by: GrantBy } | { readonly decision: 'ungranted' };

type Subject = Extract<GrantCaller, { readonly kind: 'subject' }>;

/** The resource a rule names for `request`: its resource, and `<resource>/<sub-resource>` where it has one. */
const resourceOf = (request: GrantRequest) =>
  request.subresource === null ? request.resource : request.resource + '/' + request.subresource;

/** The factory `subject` of `binding` names: its own, else a RoleBinding's; null (none) for a ClusterRoleBinding's with none. */
const namespaceOf = (subject: Exclude<RoleSubject, { readonly kind: 'Group' }>, binding: GrantBinding) =>
  subject.namespace !== undefined ? subject.namespace : binding.namespace;

/**
 * Whether `subject`, a subject of `binding`, is `caller`: the group of every caller is; else its kind is what the caller's token was minted
 * for, its names the caller's.
 */
const isCaller = (subject: GrantSubject, binding: GrantBinding, caller: Subject) => {
  if (subject.kind === 'Group') return subject.name === 'system:authenticated';
  const namespace = namespaceOf(subject, binding);
  if (namespace !== null && namespace !== caller.factory) return false;
  if (subject.kind === 'Agent') return caller.holds === 'agent' && subject.name === caller.name;
  if (subject.kind === 'Program') return caller.holds === 'program' && subject.name === caller.name;
  return caller.holds !== 'program' && caller.step !== null && caller.step === subject.name && caller.workflow === subject.workflow;
};

/** Whether `grant` holds `caller`: one of its subjects is the caller. */
const holds = (grant: BoundGrant, caller: Subject) => grant.subjects.some((subject) => isCaller(subject, grant.binding, caller));

/** Whether `grant`'s binding covers `request`'s factory: a ClusterRoleBinding every one, a RoleBinding its own. */
const inScope = (grant: BoundGrant, request: GrantRequest) =>
  grant.binding.namespace === null || grant.binding.namespace === request.factory;

/**
 * Whether `rule` covers `request` of `caller`: its resource, its verb, its name where the rule names any, and its own run where limited.
 */
const covers = (rule: RoleRule, request: GrantRequest, caller: Subject) =>
  rule.resources.includes(resourceOf(request)) &&
  rule.verbs.includes(request.verb) &&
  (rule.resourceNames.length === 0 || (request.name !== null && rule.resourceNames.includes(request.name))) &&
  (rule.ownRun !== true || (request.run !== null && request.run === caller.run));

/** Whether some rule of some binding of `bound` that holds `caller` covers `request`. */
const anyGrants = (request: GrantRequest, caller: Subject, bound: readonly BoundGrant[]) =>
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
    thePersonIsAdmin: {
      description: 'The person is granted every request, as the built-in admin holds them, whatever is bound',
      condition: ({ input: [, caller], output }) =>
        caller.kind !== 'person' || (output.decision === 'granted' && output.by.kind === 'person'),
    },
    onlyThePersonIsGrantedAsThePerson: {
      description: 'A subject is never granted as the person: what grants it is a binding',
      condition: ({ input: [, caller], output }) =>
        caller.kind === 'person' || output.decision === 'ungranted' || output.by.kind === 'binding',
    },
    aCoveringRuleGrants: {
      description: 'A subject is granted where a rule of a binding that holds it, in the binding’s scope, covers the request',
      condition: ({ input: [request, caller, bound], output }) =>
        caller.kind === 'person' || !anyGrants(request, caller, bound) || output.decision === 'granted',
    },
    noCoveringRuleIsUngranted: {
      description: 'A subject no rule bound to it covers is ungranted: rules only add, and nothing else grants',
      condition: ({ input: [request, caller, bound], output }) =>
        caller.kind === 'person' || anyGrants(request, caller, bound) || output.decision === 'ungranted',
    },
    theGrantNamedGrants: {
      description:
        'The binding a subject is granted by is one of those handed, it holds the subject in the request’s scope, and the rule named is one of that role’s and covers the request',
      condition: ({ input: [request, caller, bound], output }) =>
        caller.kind === 'person' ||
        output.decision === 'ungranted' ||
        output.by.kind === 'person' ||
        bound.some(
          (grant) =>
            output.by.kind === 'binding' &&
            sameBinding(grant.binding, output.by.binding) &&
            grant.role.kind === output.by.role.kind &&
            grant.role.name === output.by.role.name &&
            holds(grant, caller) &&
            inScope(grant, request) &&
            grant.rules.some((rule) => output.by.kind === 'binding' && sameRule(rule, output.by.rule) && covers(rule, request, caller)),
        ),
    },
  },
});

/** `grantOf`'s type, which `src/role/grant.ts` takes: whether the roles bound to a caller grant a request, and by what. */
export type GrantOf = Implementation<typeof grantOfSpec>;
