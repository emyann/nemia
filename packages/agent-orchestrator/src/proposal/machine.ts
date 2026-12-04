/**
 * A proposal's phases as a state machine: `proposalMove`, the one pure function that says what an event does to a proposal in a phase
 * (typed by `contracts/proposal-machine.contract.ts`, which proves every answer it gives). The Proposal door
 * (`proposal.store.ts`) asks it before each write and writes the phase it answers; no program writes a phase. Proposed, a proposal
 * waits; the person, or an agent whose roles let it, approves it or the person declines it; approved, a pass applies it (it claims it,
 * `applying`, before it writes an object, so a decline can no longer land among the objects' writes), leaves it waiting on its run,
 * marks it stale, sends it back to the person or drops it (`proposalApply`); a write refused midway, or a claim whose process ended,
 * leaves it failed. `proposalDiagram` prints it for the package's README, between `diagram:proposal` markers, by asking
 * `proposalMove` of every phase and event. Pure.
 */
import type { Identity } from '../daemon/daemon.ts';
import { PROPOSAL_PHASES, type ProposalPhase } from 'objects';
import type { ProposalEvent, ProposalMoved } from '../../contracts/proposal-machine.contract.ts';
import type { ApplyAction } from '../../contracts/proposal-apply.contract.ts';

export type { ProposalEvent, ProposalMove } from '../../contracts/proposal-machine.contract.ts';

/** The phase a proposal is made in. */
export const PROPOSAL_INITIAL: ProposalPhase = 'waiting';

/** Each event's move: the phases it takes a proposal from, and the phase it takes it to. */
const MOVES: Readonly<Record<ProposalEvent, { readonly from: readonly ProposalPhase[]; readonly to: ProposalPhase }>> = {
  approve: { from: ['waiting'], to: 'approved' },
  decline: { from: ['waiting', 'approved'], to: 'declined' },
  claim: { from: ['approved'], to: 'applying' },
  apply: { from: ['applying'], to: 'applied' },
  fail: { from: ['applying'], to: 'failed' },
  interrupt: { from: ['applying'], to: 'failed' },
  stale: { from: ['approved'], to: 'stale' },
  lapse: { from: ['approved'], to: 'waiting' },
  drop: { from: ['approved'], to: 'dropped' },
};

/**
 * What an event does to a proposal in a phase: the phase it moves to, or a refusal.
 * @param from The phase the proposal's record holds.
 * @param event What happens to it.
 */
export const proposalMove: ProposalMoved = (from, event) =>
  MOVES[event].from.includes(from) ? { kind: 'edge', to: MOVES[event].to } : { kind: 'refused' };

/** Each event, by the fact that makes it, in the order the diagram draws its moves. */
export const PROPOSAL_EVENTS: Readonly<Record<ProposalEvent, string>> = {
  approve: 'approved, by the person, or by an agent its roles let, under a rule',
  decline: 'declined by the person',
  claim: 'an apply claimed it',
  apply: 'applied, every object written',
  fail: 'a write refused midway',
  interrupt: 'the process that claimed it ended',
  stale: 'an object moved since it was read',
  lapse: "an agent's approval lapsed",
  drop: 'its run called off',
};

/** The events, in the order `PROPOSAL_EVENTS` says them. */
const EVENTS = Object.keys(PROPOSAL_EVENTS) as ProposalEvent[];

/** The event an action of `proposalApply` makes of an approved proposal, or none where it leaves it; an apply is a claim first. */
export const EVENT_OF_ACTION: Readonly<Record<ApplyAction, ProposalEvent | null>> = {
  apply: 'claim',
  wait: null,
  stale: 'stale',
  'back-to-person': 'lapse',
  drop: 'drop',
};

/** What a pass does with a proposal in a phase: acts on it (an approval), settles it (a claim), or leaves it. */
export const PROPOSAL_PASS: Readonly<Record<ProposalPhase, 'act' | 'settle' | 'leave'>> = {
  waiting: 'leave',
  approved: 'act',
  applying: 'settle',
  applied: 'leave',
  declined: 'leave',
  stale: 'leave',
  dropped: 'leave',
  failed: 'leave',
};

/** Whether a claim whose holder the process table names so has lapsed: its process ended or is another's now. */
export const CLAIM_LAPSED: Readonly<Record<Identity, boolean>> = { gone: true, other: true, same: false, unknown: false };

/** Every move the machine makes, in the order of the phases and events. */
const moves = () =>
  PROPOSAL_PHASES.flatMap((from) =>
    EVENTS.flatMap((event) => {
      const move = proposalMove(from, event);
      return move.kind === 'edge' ? [{ from, to: move.to, event }] : [];
    }),
  );

/** The phases no move leaves. */
export const proposalFinal = () => PROPOSAL_PHASES.filter((s) => !moves().some((m) => m.from === s));

/**
 * A proposal's lifecycle as a Mermaid state diagram: the moves, then the phases it ends in, and a phase no move names on a line of its
 * own. A phase's word is its id, so a `state "<word>" as <id>` line would draw nothing a move does not already (the docs' drawer
 * refuses such a line, `unreadLines`).
 */
export const proposalDiagram = () =>
  [
    'stateDiagram-v2',
    `  [*] --> ${PROPOSAL_INITIAL}: proposed`,
    ...moves().map((m) => `  ${m.from} --> ${m.to}: ${PROPOSAL_EVENTS[m.event]}`),
    ...PROPOSAL_PHASES.filter((s) => s !== PROPOSAL_INITIAL && !moves().some((m) => m.from === s || m.to === s)).map((s) => `  ${s}`),
    ...proposalFinal().map((s) => `  ${s} --> [*]`),
  ].join('\n');
