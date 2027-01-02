/**
 * Whether a caller's approval of a proposal goes on (agent-orchestrator, src/approval/approval.ts, `proposalApproval`), and by what: a
 * user's outright, an agent's session's under a rule a user confirmed for its agent. Every caller is judged by its roles alone, the user
 * `owner` as any other, granted by the built-in `system:owner`; approving is held as Kubernetes holds an escalation: a caller approves
 * only where the roles bound to it grant the approval of the proposal (`create` on `proposals/approve`, as the api's request for it
 * reads), grant every change the proposal makes (its verb on its resource and name), each judged by the roles' one judgement
 * (`grantOf`), and hold every rule of each Role and RoleBinding the proposal writes, at the proposal's factory (`escalationOf`,
 * `escalation.contract.ts`), so no caller grants by an approval what it does not hold itself; since the built-in `edit` grants no answer,
 * only a role that answers (`admin`, or one written so) approves. A user approves outright, under no rule, but three approvals stay kept
 * from whoever holds `admin` alone (`KeptApproval`): of a proposal it made itself, of one that widens access, and of one that writes the
 * factory's instruction. Each is a role of its own, held as the role a gate names is (`gateAnswerOf`, `gate-role.contract.ts`): the user
 * `owner` holds them all by the built-in `system:gates`, and hands one on by binding it, so who operates for a person is not that person
 * until they say so. An agent
 * approves only in its own factory (a store-wide session in any), only under one of its confirmed rules that covers every change and
 * says outright it takes a widening where the proposal widens access, and never a proposal its own agent made, from any session of it.
 * The approver is judged as its agent, the subject its rules are confirmed for, in the proposal's factory: never by the step or run of
 * the session that asks, which an approval's record does not keep. Each fact read here is the machinery's — the changes, `widens`
 * (`accessChange`), the proposer, the bindings — never an agent's claim. Called at approval, and again at apply on an agent's approval
 * (`proposalApply`). Its reason is the api's answer; its words are nobody's law. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { type ApprovedBy, type CallerKind, type ChangeVerb as ObjectsChangeVerb, type ProposalRefusal } from 'objects';
import { grantOf } from '../src/role/grant.ts';
import type { BoundGrant, GrantCaller, GrantRequest } from './role-grant.contract.ts';

/** What a proposal does to one object: makes it, writes it, or removes it. Kubernetes' verbs for a write. */
export type ChangeVerb = ObjectsChangeVerb;

/** One change a proposal carries: the resource (`workflows`, `agents`, `hires`, …), the object's name, and the verb. */
export type Change = { readonly resource: string; readonly name: string; readonly verb: ChangeVerb };

/**
 * A rule the person confirmed, under which an agent approves unasked at auto: the resources it covers, the names among them (every name
 * where empty) and the verbs; whether it takes a proposal that widens access (`widens`, said outright); and the agents whose proposals it
 * takes (every agent where empty).
 */
export type ProposalRule = {
  readonly id: string;
  readonly resources: readonly string[];
  readonly resourceNames: readonly string[];
  readonly verbs: readonly ChangeVerb[];
  readonly widens: boolean;
  readonly proposedBy: readonly string[];
};

/**
 * Who calls: a user, by its name, signed in by a standing token (`token`, its name) or an in-process program (the user `owner`, no
 * token); or an agent's session, by its agent and its factory: null for a session of the store's own (Nemia's), which acts in every
 * factory and approves there only what the roles bound to its agent in that factory grant. A user is store-wide.
 */
export type Caller =
  | { readonly kind: Extract<CallerKind, 'user'>; readonly name: string; readonly token?: string | null }
  | {
      readonly kind: Extract<CallerKind, 'agent'>;
      readonly agent: string;
      readonly factory: string | null;
    };

/** Whether `caller` is an agent's session, `name`'s: the one kind never-its-own holds. */
const isAgentNamed = (caller: Caller, name: string | null) => caller.kind === 'agent' && caller.agent === name;

/** Whether `caller` acts in `factory`: a user in any, a factory's session in its own, a store-wide session in any. */
const actsIn = (caller: Caller, factory: string) => caller.kind === 'user' || caller.factory === null || caller.factory === factory;

const mayProposeSpec = spec<(caller: Caller, factory: string) => boolean>({
  ensures: {
    anyoneInItsOwn: {
      description: 'A user proposes in any factory, a session of a factory in its own and no other, a store-wide session in any',
      condition: ({ input: [caller, factory], output }) => output === actsIn(caller, factory),
    },
  },
});

/** `mayPropose`'s type, which `src/approval/approval.ts` takes: whether a caller may make a proposal in a factory's namespace. */
export type MayPropose = Implementation<typeof mayProposeSpec>;

/**
 * A proposal as approval reads it: its factory and name, who proposed it (a user's or an agent's name; null: a proposal made before users
 * that names no agent, the owner's) and which of the two that is (`proposer`, null with it), whether it waits, its changes, whether it
 * widens, and whether it writes the factory's instruction (`instructs`: a Factory object whose spec carries one).
 */
export type ProposalFacts = {
  readonly factory: string;
  readonly name: string;
  readonly proposedBy: string | null;
  readonly proposer: CallerKind | null;
  readonly waiting: boolean;
  readonly changes: readonly Change[];
  readonly widens: boolean;
  readonly instructs: boolean;
};

/**
 * An approval `admin` does not give a user, by the name of the built-in role that does: of its own proposal, of a proposal that widens
 * access, and of one that writes the factory's instruction.
 */
export type KeptApproval = 'own-proposals' | 'wider-access' | 'factory-instruction';

/** Which of the kept approvals the caller holds in the proposal's factory, each as a gate that names that role would take its answer. */
export type KeptHeld = { readonly own: boolean; readonly wider: boolean; readonly instruction: boolean };

/**
 * What the roles bound to the caller grant of one proposal, as `approvalGranted` and `changesGranted` judge them: whether they grant the
 * approval (`create` on `proposals/approve`, by the proposal's name), whether they grant every change it makes (each as the write it
 * would be), and whether the caller holds every rule of each Role and RoleBinding the proposal writes, at its factory (`access`:
 * `escalationOf` answered `within`; true for a proposal that writes none).
 */
export type RolesGrant = { readonly approval: boolean; readonly changes: boolean; readonly access: boolean };

/**
 * What the caller stands on in the proposal's factory: its confirmed rules (an agent's; a user approves under none), the kept approvals
 * it holds (`kept`, a user's; an agent's rules say what it approves), and what its roles grant of this proposal (`approvalGranted`, `changesGranted` and `escalationOf`, read from every binding that could hold it there: the
 * factory's RoleBindings and every ClusterRoleBinding, the built-in ones among them).
 */
export type Standing = {
  readonly rules: readonly ProposalRule[];
  readonly kept: KeptHeld;
  readonly roles: RolesGrant;
};

/**
 * Why an approval is refused: any refusal of a proposal, `Ungranted` where the caller's roles do not grant the approval or a change or
 * the approval is a kept one the user does not hold (`keptLacking` names which), and
 * `Escalates` where the proposal writes a Role or a RoleBinding that grants a rule the caller does not hold.
 */
export type ApprovalRefusedReason = ProposalRefusal;

/** An approval: a user's outright (`person`, the word the record keeps), an agent's under the rule named, or refused with its reason. */
export type ApprovalVerdict =
  | { readonly kind: 'approved'; readonly by: Extract<ApprovedBy, 'person'> }
  | { readonly kind: 'approved'; readonly by: Extract<ApprovedBy, 'rule'>; readonly rule: string }
  | { readonly kind: 'refused'; readonly reason: ApprovalRefusedReason };

/**
 * `caller` as the roles judge its approval of `p`: a user as itself; an agent as the Agent subject of its name, in the proposal's factory
 * (its own, which `ownFactoryAlone` asks, or any for a store-wide session), with no run or step — as the approval is judged again at
 * apply, and its rule at confirm, which know the agent and the factory alone.
 */
const approverOf = (caller: Caller, p: ProposalFacts) => {
  const approver: GrantCaller =
    caller.kind === 'user'
      ? { kind: 'user', name: caller.name }
      : { kind: 'subject', holds: 'agent', name: caller.agent, factory: p.factory, run: null, step: null, workflow: null };
  return approver;
};

/** The request an approval of `p` is: `create` on `proposals/approve`, the proposal by its name, in its factory. */
const approvalOf = (p: ProposalFacts) =>
  ({
    verb: 'create',
    resource: 'proposals',
    subresource: 'approve',
    name: p.name,
    factory: p.factory,
    run: null,
  }) satisfies GrantRequest;

/** The request `change` of `p` is, as a write of the api would be judged: its verb on its resource and name, in the factory. */
const writeOf = (change: Change, p: ProposalFacts) =>
  ({
    verb: change.verb,
    resource: change.resource,
    subresource: null,
    name: change.name,
    factory: p.factory,
    run: null,
  }) satisfies GrantRequest;

/** Whether the roles bound in `bound` grant `request` to `caller` approving `p`. */
const granted = (request: GrantRequest, caller: Caller, p: ProposalFacts, bound: readonly BoundGrant[]) =>
  grantOf(request, approverOf(caller, p), bound).decision === 'granted';

/** Whether the caller's roles grant it the approval of `p`. */
const approvalGranted = (caller: Caller, p: ProposalFacts, bound: readonly BoundGrant[]) => granted(approvalOf(p), caller, p, bound);

/** Whether the caller's roles grant it every change of `p`: no one grants by an approval what it does not hold. */
const everyChangeGranted = (caller: Caller, p: ProposalFacts, bound: readonly BoundGrant[]) =>
  p.changes.every((change) => granted(writeOf(change, p), caller, p, bound));

/** Whether `rule` covers `change`: its resource, its name (every name where the rule names none), and its verb. */
const covers = (rule: ProposalRule, change: Change) =>
  rule.resources.includes(change.resource) &&
  (rule.resourceNames.length === 0 || rule.resourceNames.includes(change.name)) &&
  rule.verbs.includes(change.verb);

/** Whether `rule` takes the proposal: every change covered, its proposer among those it names, and a widening said outright. */
const ruleTakes = (rule: ProposalRule, p: ProposalFacts) =>
  p.changes.every((change) => covers(rule, change)) &&
  (rule.proposedBy.length === 0 || (p.proposedBy !== null && rule.proposedBy.includes(p.proposedBy))) &&
  (!p.widens || rule.widens);

/** Whether some rule of `rules` takes the proposal. */
const someRuleTakes = (rules: readonly ProposalRule[], p: ProposalFacts) => rules.some((rule) => ruleTakes(rule, p));

/** Whether the caller's roles grant the approval and every change, and it holds every rule the proposal's roles and bindings grant. */
const rolesHold = (standing: Standing) => standing.roles.approval && standing.roles.changes && standing.roles.access;

/** Whether `caller` is the user who made `p`: a user and an agent of one name are two. */
const isOwnUsers = (caller: Caller, p: ProposalFacts) =>
  caller.kind === 'user' && p.proposer === 'user' && p.proposedBy !== null && p.proposedBy === caller.name;

/** Whether a user holds every kept approval `p` asks of it. */
const keptHold = (caller: Caller, p: ProposalFacts, kept: KeptHeld) =>
  (!isOwnUsers(caller, p) || kept.own) && (!p.widens || kept.wider) && (!p.instructs || kept.instruction);

const keptLackingSpec = spec<(caller: Caller, proposal: ProposalFacts, kept: KeptHeld) => readonly KeptApproval[]>({
  ensures: {
    itsOwn: {
      description: 'A user lacks own-proposals exactly where it made the proposal itself and does not hold that role',
      condition: ({ input: [caller, p, kept], output }) => output.includes('own-proposals') === (isOwnUsers(caller, p) && !kept.own),
    },
    wider: {
      description: 'A user lacks wider-access exactly where the proposal widens access and it does not hold that role',
      condition: ({ input: [caller, p, kept], output }) =>
        output.includes('wider-access') === (caller.kind === 'user' && p.widens && !kept.wider),
    },
    instruction: {
      description: 'A user lacks factory-instruction exactly where the proposal writes the instruction and it does not hold that role',
      condition: ({ input: [caller, p, kept], output }) =>
        output.includes('factory-instruction') === (caller.kind === 'user' && p.instructs && !kept.instruction),
    },
  },
  open: true,
});

/**
 * `keptLacking`'s type, which `src/approval/approval.ts` takes: the roles a user must be handed before its approval of a proposal is
 * taken, none for an agent, whose rules judge it. The order and any repeat are the code's (`open`): a refusal names each, whatever the order.
 */
export type KeptLacking = Implementation<typeof keptLackingSpec>;

const approvalGrantedSpec = spec<(caller: Caller, proposal: ProposalFacts, bound: readonly BoundGrant[]) => boolean>({
  ensures: {
    grantedWhereTheRolesGrantIt: {
      description:
        "The approval is granted exactly where the roles grant the caller, a user or an agent, create on proposals/approve, by the proposal's name, in its factory",
      condition: ({ input: [caller, p, bound], output }) => output === approvalGranted(caller, p, bound),
    },
  },
});

/** `approvalGranted`'s type, which `src/approval/approval.ts` takes: whether the caller's roles grant the approval of a proposal. */
export type ApprovalGranted = Implementation<typeof approvalGrantedSpec>;

const changesGrantedSpec = spec<(caller: Caller, proposal: ProposalFacts, bound: readonly BoundGrant[]) => boolean>({
  ensures: {
    grantedWhereEveryOneIs: {
      description:
        'The changes are granted exactly where the roles grant the caller every change as the write it would be: its verb on its resource and name',
      condition: ({ input: [caller, p, bound], output }) => output === everyChangeGranted(caller, p, bound),
    },
  },
});

/** `changesGranted`'s type, which `src/approval/approval.ts` takes: whether the caller's roles grant every change of a proposal. */
export type ChangesGranted = Implementation<typeof changesGrantedSpec>;

const proposalApprovalSpec = spec<(caller: Caller, proposal: ProposalFacts, standing: Standing) => ApprovalVerdict>({
  ensures: {
    onlyWhileWaiting: {
      description: 'A proposal no longer waiting (approved, applied, declined, stale or dropped) is approved by no one',
      condition: ({ input: [, p], output }) => p.waiting || (output.kind === 'refused' && output.reason === 'NotWaiting'),
    },
    ownFactoryAlone: {
      description: "An agent's session approves nothing of another factory's",
      condition: ({ input: [caller, p], output }) => actsIn(caller, p.factory) || output.kind === 'refused',
    },
    neverItsOwnAgents: {
      description: 'No agent approves a proposal its own agent made, from any session of it',
      condition: ({ input: [caller, p], output }) => !isAgentNamed(caller, p.proposedBy) || output.kind === 'refused',
    },
    grantedTheApproval: {
      description:
        "No caller, the owner included, approves where its roles do not grant it the approval of proposals, create on proposals/approve, in the proposal's factory",
      condition: ({ input: [, , standing], output }) => standing.roles.approval || output.kind === 'refused',
    },
    grantedEveryChange: {
      description:
        'No caller approves where its roles do not grant it every change the proposal makes, its verb on its resource and name: no one grants what they do not hold',
      condition: ({ input: [, , standing], output }) => standing.roles.changes || output.kind === 'refused',
    },
    neverPastWhatItHolds: {
      description:
        'No caller approves a proposal that writes a role or a role binding granting a rule the caller does not hold at the proposal’s factory',
      condition: ({ input: [, , standing], output }) => standing.roles.access || output.kind === 'refused',
    },
    noUserApprovesItsOwnUnlessHanded: {
      description: 'No user approves a proposal it made itself unless it holds own-proposals, whatever else its roles grant',
      condition: ({ input: [caller, p, standing], output }) =>
        !isOwnUsers(caller, p) || standing.kept.own || output.kind === 'refused',
    },
    noUserWidensUnlessHanded: {
      description: 'No user approves a proposal that widens access unless it holds wider-access, whoever made it',
      condition: ({ input: [caller, p, standing], output }) =>
        caller.kind === 'agent' || !p.widens || standing.kept.wider || output.kind === 'refused',
    },
    noUserInstructsUnlessHanded: {
      description: 'No user approves a proposal that writes the factory’s instruction unless it holds factory-instruction',
      condition: ({ input: [caller, p, standing], output }) =>
        caller.kind === 'agent' || !p.instructs || standing.kept.instruction || output.kind === 'refused',
    },
    aUserApprovesOutright: {
      description: 'A user’s approval is outright, never under a rule',
      condition: ({ input: [caller], output }) => caller.kind === 'agent' || output.kind === 'refused' || output.by === 'person',
    },
    anAgentApprovesUnderARuleThatTakesIt: {
      description:
        'An agent’s approval names a confirmed rule that covers every change, takes its proposer, and says outright it takes a widening where the proposal widens',
      condition: ({ input: [caller, p, standing], output }) =>
        caller.kind === 'user' ||
        output.kind === 'refused' ||
        (output.by === 'rule' && standing.rules.some((rule) => rule.id === output.rule && ruleTakes(rule, p))),
    },
    aUserApprovesWhatItsRolesHold: {
      description:
        'A user approves a waiting proposal wherever its roles grant the approval and every change, it holds every rule the proposal grants, and it holds each kept approval the proposal asks',
      condition: ({ input: [caller, p, standing], output }) =>
        !(caller.kind === 'user' && p.waiting && rolesHold(standing) && keptHold(caller, p, standing.kept)) ||
        (output.kind === 'approved' && output.by === 'person'),
    },
    anAgentApprovesWhenAllHold: {
      description:
        'An agent of the factory approves a waiting proposal its agent did not make, where its roles grant the approval and every change, it holds every rule the proposal grants, and a rule takes it',
      condition: ({ input: [caller, p, standing], output }) =>
        !(
          caller.kind === 'agent' &&
          p.waiting &&
          actsIn(caller, p.factory) &&
          !isAgentNamed(caller, p.proposedBy) &&
          rolesHold(standing) &&
          someRuleTakes(standing.rules, p)
        ) || output.kind === 'approved',
    },
  },
  open: ['output.reason', 'output.rule'],
});

/** `proposalApproval`'s type, which `src/approval/approval.ts` takes. */
export type ProposalApproval = Implementation<typeof proposalApprovalSpec>;
