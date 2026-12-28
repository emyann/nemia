/**
 * What the Roles page asks before it offers a role to be handed on, and what it then offers (apps/web, src/lib/roles.ts):
 *
 * - `gateAsksOf`: the gates one rule of the role answers, each asked of the api's access review beside the write of the binding. The answer
 *   of a gate is the one permission no built-in role for people holds, so whoever may write a binding by a built-in role and holds these
 *   gates holds the whole role. A hand-written role that grants the write alone is refused by the api, the judge of every write.
 * - `bindOffered`: whether the act is offered, from what the roles say of each of those calls.
 * - `takeBackOffered`: whether one holder of a binding is offered Take back. The user `owner` never is: it holds everything by Nemia's own
 *   binding. Nor is an agent, a step, a program or the group of every caller, which are written by other ways; nor a holder of a binding
 *   the template keeps or Nemia serves, which the api refuses to change.
 *
 * Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ResourceAttributes, RoleBinding, RoleRule, RoleSubject } from 'objects';
import type { MaySay } from './fix-stand.contract.ts';

/** Who wrote a binding: the person, the factory's template, or Nemia. */
export type BindingOrigin = RoleBinding['status']['origin'];

/** Whether `rule` answers gates that name a role; one limited to its holder's own run answers none. */
const answersGates = (rule: RoleRule) => rule.resources.includes('gates/answer') && rule.verbs.includes('create') && rule.ownRun !== true;

/** Whether `ask` is the answer of a gate that names a role. */
const isAnswer = (ask: ResourceAttributes) => ask.resource === 'gates' && ask.subresource === 'answer' && ask.verb === 'create';

const gateAsksSpec = spec<(factory: string, rule: RoleRule) => readonly ResourceAttributes[]>({
  ensures: {
    aRuleThatAnswersNoGateAsksNothing: {
      description: 'A rule that answers no gate asks nothing, so no act is hidden for a permission the page does not judge',
      condition: ({ input: [, rule], output }) => answersGates(rule) || output.length === 0,
    },
    eachGateNamedIsAsked: {
      description: 'Each gate the rule answers by its name is asked by that name',
      condition: ({ input: [, rule], output }) =>
        !answersGates(rule) || rule.resourceNames.every((name) => output.some((ask) => ask.name === name)),
    },
    everyGateIsAskedAsEvery: {
      description: 'A rule that answers every gate, naming none, is asked with no name, which only a holder of every gate passes',
      condition: ({ input: [, rule], output }) =>
        !answersGates(rule) || rule.resourceNames.length > 0 || output.some((ask) => ask.name === undefined),
    },
    onlyItsGatesAreAsked: {
      description: 'Nothing is asked but the answer of a gate the rule answers, in the factory the binding is in',
      condition: ({ input: [factory, rule], output }) =>
        output.every(
          (ask) =>
            isAnswer(ask) &&
            ask.namespace === factory &&
            (ask.name === undefined ? rule.resourceNames.length === 0 : rule.resourceNames.includes(ask.name)),
        ),
    },
  },
});

/** `gateAsksOf`'s type: what is asked, for one `rule` of a role, before the role is offered in `factory`. */
export type GateAsksOf = Implementation<typeof gateAsksSpec>;

const bindOfferedSpec = spec<(may: readonly MaySay[]) => boolean>({
  ensures: {
    offeredUnlessRefusedOrUnanswered: {
      description:
        'The act is offered exactly where no call is refused and none is still being read; roles that could not be read hide nothing',
      condition: ({ input: [may], output }) => output === may.every((one) => one === 'yes' || one === 'unread'),
    },
  },
});

/** `bindOffered`'s type: whether the act is offered, from what the roles say of the binding's write and of each gate asked. */
export type BindOffered = Implementation<typeof bindOfferedSpec>;

const takeBackOfferedSpec = spec<(holder: RoleSubject, origin: BindingOrigin, offered: boolean) => boolean>({
  ensures: {
    neverTheOwner: {
      description: 'The user owner is never offered Take back',
      condition: ({ input: [holder], output }) => !(holder.kind === 'User' && holder.name === 'owner') || !output,
    },
    usersAlone: {
      description: 'An agent, a step, a program and the group of every caller are never offered Take back',
      condition: ({ input: [holder], output }) => holder.kind === 'User' || !output,
    },
    onlyWhatAPersonWrote: {
      description: 'A holder of a binding the template keeps, or of one of Nemia’s own, is never offered Take back',
      condition: ({ input: [, origin], output }) => origin === 'user' || !output,
    },
    onlyWhoMayHandItOn: {
      description: 'Take back is never offered to a viewer who may not hand the role on',
      condition: ({ input: [, , offered], output }) => offered || !output,
    },
    anyOtherUserIsOffered: {
      description: 'Any user but owner, on a binding a person wrote, is offered Take back to a viewer who may hand the role on',
      condition: ({ input: [holder, origin, offered], output }) =>
        !(holder.kind === 'User' && holder.name !== 'owner' && origin === 'user' && offered) || output,
    },
  },
});

/** `takeBackOffered`'s type: whether `holder` of a binding of `origin` is offered Take back, `offered` being `bindOffered` of its role. */
export type TakeBackOffered = Implementation<typeof takeBackOfferedSpec>;
