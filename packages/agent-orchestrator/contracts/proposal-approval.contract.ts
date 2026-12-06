/**
 * Whether a caller's approval of a proposal goes on (agent-orchestrator, src/approval/approval.ts, `proposalApproval`), and by what: the
 * user `owner`'s outright, where the person's stood; or any other caller's — another user, held as an agent's standing token was, or an
 * agent's session — under a rule the owner confirmed and within what its roles grant. In what follows, "an agent" is any caller but the
 * owner, and "the person" the owner. Any agent of a factory may propose;
 * approving is held as Kubernetes holds an escalation: an agent approves only where the roles bound to it grant the approval of the
 * proposal (`create` on `proposals/approve`, as the api's request for it reads) and also grant every change the proposal makes (its
 * verb on its resource and name), each judged by the roles' one judgement (`grantOf`), so no agent grants by an approval what it does not
 * hold itself; only where the factory is at `auto`, as gates are answered; only under one of its confirmed rules that covers every change,
 * and that says outright it takes a widening where the proposal widens access; never a proposal its own agent made, from any session of
 * it; and never one that changes a role or a role binding, which grant access: those the person alone approves, whatever an agent's
 * roles, rules or level. The approver is judged as its agent, the subject its rules are confirmed for, in the proposal's factory: never
 * by the step or run of the session that asks, which an approval's record does not keep. The person approves any proposal still
 * waiting. Each
 * fact read here is the machinery's — the changes, `widens` (`accessChange`), the proposer, the level, the bindings — never an agent's
 * claim. Called at approval, and again at apply on an agent's approval (`proposalApply`). Its reason is the api's answer; its words are
 * nobody's law. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import {
  OWNER_USER,
  type ApprovedBy,
  type CallerKind,
  type ChangeVerb as ObjectsChangeVerb,
  type Level,
  type ProposalRefusal,
} from 'objects';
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

/**
 * Whether `caller` is the user `owner`, who approves what waits until the guard's removal judges every user by its roles alone: the one
 * user that stands where the person stood.
 */
const isOwner = (caller: Caller) => caller.kind === 'user' && caller.name === OWNER_USER;

/** The name `caller`'s proposals are made under and its rules are confirmed for: a user's, or its agent's. */
const nameOf = (caller: Caller) => (caller.kind === 'user' ? caller.name : caller.agent);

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

/** The level a factory is worked at, the store's where it says none. */
export type ProposalLevel = Level;

/**
 * A proposal as approval reads it: its factory and name, who proposed it (a user's or an agent's name; null: a proposal made before users
 * that names no agent, the owner's), whether it waits, its changes, and whether it widens.
 */
export type ProposalFacts = {
  readonly factory: string;
  readonly name: string;
  readonly proposedBy: string | null;
  readonly waiting: boolean;
  readonly changes: readonly Change[];
  readonly widens: boolean;
};

/**
 * What the roles bound to the calling agent grant of one proposal, as `approvalGranted` and `changesGranted` judge them: whether they
 * grant the approval (`create`
 * on `proposals/approve`, by the proposal's name) and whether they grant every change it makes (each as the write it would be).
 */
export type RolesGrant = { readonly approval: boolean; readonly changes: boolean };

/**
 * What the calling agent stands on in the proposal's factory: the level, its confirmed rules, and what its roles grant of this proposal
 * (`approvalGranted` and `changesGranted`, read from every binding that could hold it there: the factory's RoleBindings and every
 * ClusterRoleBinding).
 */
export type Standing = {
  readonly level: ProposalLevel;
  readonly rules: readonly ProposalRule[];
  readonly roles: RolesGrant;
};

/**
 * Why an approval is refused: any refusal of a proposal, `person-only` among them for an agent's approval of a change of access (a role
 * or a role binding), which the person alone approves, and `ungranted` where the agent's roles do not grant the approval or a change.
 */
export type ApprovalRefusedReason = ProposalRefusal;

/** An approval: the person's, an agent's under the rule named, or refused with its reason. */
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

/**
 * The resources whose change grants access, as a proposal's changes name them: a factory's roles and role bindings, and the store-wide
 * ones beside them, the plurals objects' `RESOURCE_PLURALS` serves the four kinds by.
 */
const ROLE_RESOURCES: readonly string[] = ['roles', 'rolebindings', 'clusterroles', 'clusterrolebindings'];

/** Whether the proposal changes access: some change of it is of a role or a role binding. */
const changesAccess = (p: ProposalFacts) => p.changes.some((change) => ROLE_RESOURCES.includes(change.resource));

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
      condition: ({ input: [, p], output }) => p.waiting || (output.kind === 'refused' && output.reason === 'not-waiting'),
    },
    ownerApprovesWhatWaits: {
      description: 'The user owner approves any proposal that waits, whoever proposed it, whatever the level',
      condition: ({ input: [caller, p], output }) =>
        !(isOwner(caller) && p.waiting) || (output.kind === 'approved' && output.by === 'person'),
    },
    onlyTheOwnerApprovesOutright: {
      description: 'No caller but the user owner approves outright: any other user, and every agent, approves under a rule or not at all',
      condition: ({ input: [caller], output }) => isOwner(caller) || !(output.kind === 'approved' && output.by === 'person'),
    },
    ownFactoryAlone: {
      description: "An agent's session approves nothing of another factory's",
      condition: ({ input: [caller, p], output }) => actsIn(caller, p.factory) || output.kind === 'refused',
    },
    neverItsOwn: {
      description:
        'No caller but the owner approves a proposal made under its own name: a user its own, an agent its own agent’s, from any session of it',
      condition: ({ input: [caller, p], output }) => isOwner(caller) || p.proposedBy !== nameOf(caller) || output.kind === 'refused',
    },
    othersOnlyAtAuto: {
      description:
        'At manual and semi-auto every proposal waits on the owner: any other user, as an agent, approves only at auto, held as an agent’s standing token was',
      condition: ({ input: [caller, , standing], output }) => isOwner(caller) || standing.level === 'auto' || output.kind === 'refused',
    },
    grantedTheApproval: {
      description:
        "A caller other than the owner approves only where its roles grant it the approval of proposals, create on proposals/approve, in the proposal's factory",
      condition: ({ input: [caller, , standing], output }) => isOwner(caller) || standing.roles.approval || output.kind === 'refused',
    },
    grantedEveryChange: {
      description:
        'A caller other than the owner approves only where its roles grant it every change the proposal makes, its verb on its resource and name: no one grants what they do not hold',
      condition: ({ input: [caller, , standing], output }) => isOwner(caller) || standing.roles.changes || output.kind === 'refused',
    },
    underARuleThatTakesIt: {
      description:
        'An approval by a caller other than the owner names a confirmed rule that covers every change, takes its proposer, and says outright it takes a widening where the proposal widens',
      condition: ({ input: [caller, p, standing], output }) =>
        isOwner(caller) ||
        output.kind === 'refused' ||
        (output.by === 'rule' && standing.rules.some((rule) => rule.id === output.rule && ruleTakes(rule, p))),
    },
    neverAccessByAnother: {
      description:
        'No caller but the owner approves a proposal that changes a role or a role binding, whatever its roles, its rules or the level, until the guard part judges access changes by roles',
      condition: ({ input: [caller, p], output }) => isOwner(caller) || !changesAccess(p) || output.kind === 'refused',
    },
    anotherApprovesWhenAllHold: {
      description:
        'A user other than the owner, or an agent of the factory, approves a waiting proposal it did not make, that changes no role or role binding, at auto, where its roles grant the approval and every change, under a rule that takes it',
      condition: ({ input: [caller, p, standing], output }) =>
        !(
          !isOwner(caller) &&
          p.waiting &&
          !changesAccess(p) &&
          actsIn(caller, p.factory) &&
          p.proposedBy !== nameOf(caller) &&
          standing.level === 'auto' &&
          standing.roles.approval &&
          standing.roles.changes &&
          someRuleTakes(standing.rules, p)
        ) || output.kind === 'approved',
    },
  },
  open: ['output.reason', 'output.rule'],
});

/** `proposalApproval`'s type, which `src/approval/approval.ts` takes. */
export type ProposalApproval = Implementation<typeof proposalApprovalSpec>;
