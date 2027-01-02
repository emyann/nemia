/**
 * Who may answer a gate that names a role (agent-orchestrator, src/role/gate-role.ts), as Kubernetes keeps who may approve a certificate:
 * beside the right to the approval itself, a permission on the thing named, `approve` on `signers` by its `resourceNames`. Here that
 * permission is `create` on `gates/answer`, by the role's name, a resource no endpoint serves. It is granted as any other is, by a rule of
 * a role a binding names, and judged by the roles' one judgement (`grantOf`); what makes it differ is that no built-in role for people
 * grants it (`builtin-roles.contract.ts`), so nobody has it by `admin`, and the user `owner` has it by a built-in binding of its own.
 *
 * Four decisions: whether an answer at a gate is taken (`gateAnswerOf`); whether a binding hands a gate's role to its subjects
 * (`handsGateOf`); which gates a role's rules answer (`gateReachOf`), which every write and removal of a role or a binding is judged by,
 * before it and after it, against what its writer holds; and what a pass does with an object of access of a factory's tree
 * (`treeAccessOf`), which no caller writes, so it hands no gate to anyone. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RoleRule } from 'objects';
import { grantOf } from '../src/role/grant.ts';
import type { BoundGrant, GrantCaller, GrantRequest } from './role-grant.contract.ts';

/**
 * The permission to answer the gates that name `role`, in the factory `factory` (null: store-wide, which only a ClusterRoleBinding
 * gives), as the roles judge a request.
 */
const answering = (role: string, factory: string | null) =>
  ({ verb: 'create', resource: 'gates', subresource: 'answer', name: role, factory, run: null }) satisfies GrantRequest;

/** Whether an answer at a gate is taken, or refused since its caller does not hold the role the gate names. */
export type GateAnswer = 'taken' | 'refused';

const gateAnswerOfSpec = spec<
  (role: string | null, factory: string | null, caller: GrantCaller | null, bound: readonly BoundGrant[]) => GateAnswer
>({
  ensures: {
    aGateWithNoRoleTakesAnyAnswer: {
      description: 'A gate that names no role takes the answer of whoever reached it, as the api’s roles let them',
      condition: ({ input: [role], output }) => role !== null || output === 'taken',
    },
    nobodyKnownIsRefused: {
      description: 'A gate that names a role refuses an answer whose caller is not known',
      condition: ({ input: [role, , caller], output }) => role === null || caller !== null || output === 'refused',
    },
    exactlyWhoHoldsTheRole: {
      description:
        'A gate that names a role takes a known caller’s answer exactly where the roles bound to it now grant answering that role’s gates',
      condition: ({ input: [role, factory, caller, bound], output }) =>
        role === null ||
        caller === null ||
        (output === 'taken') === (grantOf(answering(role, factory), caller, bound).decision === 'granted'),
    },
  },
});

/**
 * `gateAnswerOf`'s type: whether the gate that names `role` (null: none) of a run in `factory` takes the answer of `caller` (null: not
 * known), from the bindings as they stand at the answer. An act `admin` does not give (a kept approval, an upgrade of unvouched code, a
 * write of a factory's instruction, a catalog vouched for) is asked the same way, by the name of the built-in role that gives it, with no
 * factory where the act is the store's.
 */
export type GateAnswerOf = Implementation<typeof gateAnswerOfSpec>;

/**
 * Whether `rule` lets its holder answer some gate that names a role: not one limited to its holder's own run, which reaches no request that
 * names none, as an answer's does.
 */
const answers = (rule: RoleRule) => rule.resources.includes('gates/answer') && rule.verbs.includes('create') && rule.ownRun !== true;

/** Whether `grant` lets its subjects answer the gates that name `role` in `factory`. */
const hands = (grant: BoundGrant, role: string, factory: string) =>
  (grant.binding.namespace === null || grant.binding.namespace === factory) &&
  grant.rules.some((rule) => answers(rule) && (rule.resourceNames.length === 0 || rule.resourceNames.includes(role)));

const handsGateOfSpec = spec<(role: string, factory: string, grant: BoundGrant) => boolean>({
  ensures: {
    exactlyWhereItsRoleAnswers: {
      description:
        'A binding hands a role’s gates exactly where it reaches the factory and a rule of its role answers gates, that role’s or every one’s',
      condition: ({ input: [role, factory, grant], output }) => output === hands(grant, role, factory),
    },
  },
});

/**
 * `handsGateOf`'s type: whether a binding lets its subjects answer the gates that name `role` in `factory`. The subjects of those that do
 * are the role's present holders, as a run serves them.
 */
export type HandsGateOf = Implementation<typeof handsGateOfSpec>;

/** The gates some rules answer: each role's by its name, or every role's (`every`). */
export type GateReach = { readonly every: boolean; readonly roles: readonly string[] };

const gateReachOfSpec = spec<(rules: readonly RoleRule[]) => GateReach>({
  ensures: {
    everyWhereARuleNamesNone: {
      description: 'Rules answer every role’s gates exactly where one that answers gates names no role',
      condition: ({ input: [rules], output }) => output.every === rules.some((rule) => answers(rule) && rule.resourceNames.length === 0),
    },
    onlyWhatARuleNames: {
      description: 'Each role whose gates are answered is named by a rule that answers gates',
      condition: ({ input: [rules], output }) =>
        output.roles.every((role) => rules.some((rule) => answers(rule) && rule.resourceNames.includes(role))),
    },
    allThatARuleNames: {
      description: 'Every role a rule that answers gates names is one whose gates are answered',
      condition: ({ input: [rules], output }) =>
        rules.every((rule) => !answers(rule) || rule.resourceNames.every((role) => output.roles.includes(role))),
    },
  },
});

/** `gateReachOf`'s type: the gates the rules of a role let its holder answer. */
export type GateReachOf = Implementation<typeof gateReachOfSpec>;

/**
 * What a pass does with one object of access of a factory's tree: write it; or leave it unwritten and say so, since it would hand a gate's
 * role to someone (`HandsAGate`), as a binding or as a role someone is already bound to.
 */
export type TreeAccess = 'write' | 'HandsAGate';

/** Whether rules answer some gate that names a role. */
const some = (reach: GateReach) => reach.every || reach.roles.length > 0;

/** Whether `next` answers a gate `was` does not. */
const gains = (was: GateReach, next: GateReach) => !was.every && (next.every || next.roles.some((role) => !was.roles.includes(role)));

const treeAccessOfSpec = spec<(object: 'role' | 'binding', was: GateReach, next: GateReach, bound: boolean) => TreeAccess>({
  ensures: {
    noBindingHandsAGate: {
      description: 'A binding of the tree to a role that answers a gate naming a role is never written',
      condition: ({ input: [object, , next], output }) => object !== 'binding' || !some(next) || output === 'HandsAGate',
    },
    noBoundRoleGainsAGate: {
      description: 'A role of the tree someone is bound to is not written where it would answer a gate it does not answer now',
      condition: ({ input: [object, was, next, bound], output }) =>
        object !== 'role' || !bound || !gains(was, next) || output === 'HandsAGate',
    },
    theRestIsWritten: {
      description:
        'Any other object is written: a binding to a role that answers no such gate, a role nobody is bound to, and one that gains no gate',
      condition: ({ input: [object, was, next, bound], output }) =>
        (object === 'binding' ? some(next) : bound && gains(was, next)) || output === 'write',
    },
  },
});

/**
 * `treeAccessOf`'s type: what a pass does with a Role or a binding of a factory's tree, from the gates its role answers as the store holds
 * it (`was`, none where it holds none) and as the tree has it (`next`), and whether a binding of the store names the role (`bound`).
 */
export type TreeAccessOf = Implementation<typeof treeAccessOfSpec>;
