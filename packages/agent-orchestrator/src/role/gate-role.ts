/**
 * Who may answer a gate that names a role, and what hands that answer to someone, proved by `contracts/gate-role.contract.ts`: whether an
 * answer is taken (`gateAnswerOf`), whether a binding hands a role's gates (`handsGateOf`), which gates a role's rules answer
 * (`gateReachOf`), and what a pass does with an object of access of a factory's tree (`treeAccessOf`). Pure.
 */
import type { RoleRule } from 'objects';
import type { GateAnswerOf, GateReach, GateReachOf, HandsGateOf, TreeAccessOf } from '../../contracts/gate-role.contract.ts';
import { grantOf } from './grant.ts';

export type { GateReach } from '../../contracts/gate-role.contract.ts';

/**
 * Whether the gate that names `role`, of a run in `factory`, takes the answer of `caller`, from the bindings as they stand now.
 * @param role The role the gate names, or null where it names none: whoever reached it may answer.
 * @param factory The factory the run is in.
 * @param caller Who answers, or null where nobody is known.
 * @param bound Every binding that could hold the caller there, each with its role's rules.
 */
export const gateAnswerOf: GateAnswerOf = (role, factory, caller, bound) => {
  if (role === null) return 'taken';
  if (caller === null) return 'refused';
  const request = { verb: 'create', resource: 'gates', subresource: 'answer', name: role, factory, run: null } as const;
  return grantOf(request, caller, bound).decision === 'granted' ? 'taken' : 'refused';
};

/**
 * Whether `rule` lets its holder answer some gate that names a role: one limited to its holder's own run reaches none.
 * @param rule The rule.
 */
const answersGates = (rule: RoleRule) => rule.resources.includes('gates/answer') && rule.verbs.includes('create') && rule.ownRun !== true;

/**
 * Whether the binding `grant` lets its subjects answer the gates that name `role` in `factory`.
 * @param role The role a gate names.
 * @param factory The factory the gate's run is in.
 * @param grant One binding with its role's rules.
 */
export const handsGateOf: HandsGateOf = (role, factory, grant) =>
  (grant.binding.namespace === null || grant.binding.namespace === factory) &&
  grant.rules.some((rule) => answersGates(rule) && (rule.resourceNames.length === 0 || rule.resourceNames.includes(role)));

/**
 * The gates `rules` answer: each role's by its name, or every role's.
 * @param rules The rules of a role.
 */
export const gateReachOf: GateReachOf = (rules) => {
  let reach: GateReach = { every: false, roles: [] };
  for (const rule of rules)
    if (answersGates(rule))
      reach = { every: reach.every || rule.resourceNames.length === 0, roles: [...reach.roles, ...rule.resourceNames] };
  return reach;
};

/**
 * What a pass does with a Role or a binding of a factory's tree, which no caller writes: written, or left unwritten since it would hand a
 * gate's role to someone.
 * @param object Whether the object is a role or a binding.
 * @param was The gates the role answers as the store holds it, none where it holds none.
 * @param next The gates the role answers as the tree has it.
 * @param bound Whether a binding of the store names the role.
 */
export const treeAccessOf: TreeAccessOf = (object, was, next, bound) => {
  if (object === 'binding') return next.every || next.roles.length > 0 ? 'HandsAGate' : 'write';
  if (!bound || was.every) return 'write';
  return next.every || next.roles.some((role) => !was.roles.includes(role)) ? 'HandsAGate' : 'write';
};
