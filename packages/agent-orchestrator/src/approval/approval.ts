/**
 * Whether a caller may propose in a factory, and whether its approval of a proposal goes on (`contracts/proposal-approval.contract.ts`):
 * the user `owner` approves anything still waiting; any other caller (an agent, or another user, held as an agent's standing token was) only at
 * auto, where its roles grant the approval and every change, under a confirmed rule that takes the proposal, never its own, and never one
 * that changes a role or a role binding, which grant access and which the owner alone approves. Pure.
 */
import { OWNER_USER, PERSON_APPROVED_RESOURCES } from 'objects';
import { grantOf } from '../role/index.ts';
import type { BoundGrant, GrantCaller, GrantRequest } from '../../contracts/role-grant.contract.ts';
import type {
  ApprovalGranted,
  Caller,
  Change,
  ChangesGranted,
  MayPropose,
  ProposalApproval,
  ProposalFacts,
  ProposalRule,
} from '../../contracts/proposal-approval.contract.ts';

/** Whether `caller` is the user `owner`. */
const isOwner = (caller: Caller) => caller.kind === 'user' && caller.name === OWNER_USER;

/** The name `caller`'s proposals are made under and its rules are confirmed for: a user's, or its agent's. */
const nameOf = (caller: Caller) => (caller.kind === 'user' ? caller.name : caller.agent);

/** Whether `caller` acts in `factory`: a user anywhere, a factory's session in its own, a store-wide session (Nemia's) in any. */
const actsIn = (caller: Caller, factory: string) => caller.kind === 'user' || caller.factory === null || caller.factory === factory;

/**
 * Whether `caller` may propose in `factory`: a user anywhere, a factory's session in its own, a store-wide session in any.
 * @param caller Who proposes: a user, or an agent with the factory it works in, null where it is store-wide.
 * @param factory The name of the factory the proposal is made in.
 */
export const mayPropose: MayPropose = (caller, factory) => actsIn(caller, factory);

/**
 * Whether `rule` covers `change`: its resource, its name (every name where the rule names none), and its verb.
 * @param rule A rule the person confirmed: its resources, its names and its verbs.
 * @param change One change of a proposal: its resource, its name and its verb.
 */
const covers = (rule: ProposalRule, change: Change) =>
  rule.resources.includes(change.resource) &&
  (rule.resourceNames.length === 0 || rule.resourceNames.includes(change.name)) &&
  rule.verbs.includes(change.verb);

/**
 * Whether the roles in `bound` grant `request` to `caller`: a user as itself, an agent as the Agent subject of the proposal's factory with no
 * run or step.
 * @param request The request the approval or a change of the proposal is.
 * @param caller The approving user or agent.
 * @param p The proposal as approval reads it.
 * @param bound Every binding that could hold the caller in the proposal's factory, with its role's rules.
 */
const granted = (request: GrantRequest, caller: Caller, p: ProposalFacts, bound: readonly BoundGrant[]) => {
  const subject: GrantCaller =
    caller.kind === 'user'
      ? { kind: 'user', name: caller.name }
      : { kind: 'subject', holds: 'agent', name: caller.agent, factory: p.factory, run: null, step: null, workflow: null };
  return grantOf(request, subject, bound).decision === 'granted';
};

/**
 * Whether the roles bound to `caller` grant the approval of `p`: `create` on `proposals/approve`, by the proposal's name, in its
 * factory (`contracts/proposal-approval.contract.ts`, `approvalGranted`).
 * @param caller The approving user or agent.
 * @param p The proposal as approval reads it.
 * @param bound Every binding that could hold the agent in the proposal's factory, with its role's rules.
 */
export const approvalGranted: ApprovalGranted = (caller, p, bound) =>
  granted(
    { verb: 'create', resource: 'proposals', subresource: 'approve', name: p.name, factory: p.factory, run: null },
    caller,
    p,
    bound,
  );

/**
 * Whether the roles bound to `caller` grant every change of `p`, each as the write of the api it would be (its verb on its
 * resource and name): no one grants by an approval what it does not hold (`contracts/proposal-approval.contract.ts`, `changesGranted`).
 * @param caller The approving user or agent.
 * @param p The proposal as approval reads it.
 * @param bound Every binding that could hold the agent in the proposal's factory, with its role's rules.
 */
export const changesGranted: ChangesGranted = (caller, p, bound) =>
  p.changes.every((change) =>
    granted(
      { verb: change.verb, resource: change.resource, subresource: null, name: change.name, factory: p.factory, run: null },
      caller,
      p,
      bound,
    ),
  );

/** Whether `rule` takes the proposal: every change covered, its proposer among those it names, and a widening said outright. */
const ruleTakes = (rule: ProposalRule, p: ProposalFacts) =>
  p.changes.every((change) => covers(rule, change)) &&
  (rule.proposedBy.length === 0 || (p.proposedBy !== null && rule.proposedBy.includes(p.proposedBy))) &&
  (!p.widens || rule.widens);

/** Whether the proposal changes access: some change of it is of a role or a role binding. */
const changesAccess = (p: ProposalFacts) =>
  p.changes.some((change) => PERSON_APPROVED_RESOURCES.some((resource) => resource === change.resource));

/**
 * Whether `caller`'s approval of the proposal `p` goes on, and by whom, or why it is refused: the owner approves anything still
 * waiting; any other caller only in its own factory, never its own agent's proposal, at auto, never one that changes a role or a role binding
 * (`person-only`), where its roles grant the approval and every change (`ungranted`), and under a confirmed rule that takes the proposal.
 * @param caller Who approves: a user, or an agent with the factory it works in.
 * @param p The proposal as approval reads it: whether it waits, its factory, its proposer, its changes and whether it widens.
 * @param standing What the calling agent stands on in the proposal's factory: the level, its confirmed rules and what its roles grant
 * of the proposal.
 */
export const proposalApproval: ProposalApproval = (caller, p, standing) => {
  if (!p.waiting) return { kind: 'refused', reason: 'not-waiting' };
  if (isOwner(caller)) return { kind: 'approved', by: 'person' };
  if (!actsIn(caller, p.factory)) return { kind: 'refused', reason: 'other-factory' };
  if (p.proposedBy === nameOf(caller)) return { kind: 'refused', reason: 'own-agent' };
  if (standing.level !== 'auto') return { kind: 'refused', reason: 'not-auto' };
  if (changesAccess(p)) return { kind: 'refused', reason: 'person-only' };
  if (!standing.roles.approval || !standing.roles.changes) return { kind: 'refused', reason: 'ungranted' };
  const rule = standing.rules.find((r) => ruleTakes(r, p));
  return rule === undefined ? { kind: 'refused', reason: 'no-rule' } : { kind: 'approved', by: 'rule', rule: rule.id };
};
