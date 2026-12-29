/**
 * What a proposal's page decides of its Status box, its folds and its stale diffs (`ProposalCard`, `ProposalChanges`,
 * `ProposalDiff`), and what its message says and how it is drawn there and in the Proposals list (`ProposalListRow`),
 * the first two proved by `contracts/proposal-status.contract.ts`. Which of Approve, Decline and Propose undo a phase offers is objects'
 * `PROPOSAL_OFFERS`. Each is a table over every phase, so a ninth phase fails the typecheck until it is placed. Pure.
 */
import { PROPOSAL_OFFERS, type ProposalPhase, type ProposalStatus } from 'objects';
import type { FoldedOpen, StatusBoxOf, StatusHead, StatusHue } from '../../contracts/proposal-status.contract.ts';

/** The heading of each phase's Status box. */
const HEAD: Record<ProposalPhase, StatusHead> = {
  waiting: 'waiting',
  approved: 'status',
  applying: 'status',
  applied: 'status',
  declined: 'status',
  stale: 'status',
  dropped: 'status',
  failed: 'failed',
};

/** The hue of each heading. */
const HUE: Record<StatusHead, StatusHue> = { waiting: 'yours', failed: 'failure', status: 'none' };

/**
 * The Status box's heading, its hue, and whether it says the proposal applies when its run ends well.
 * @public tsverify proves it through this export.
 * @param facts The proposal's phase and when it applies.
 */
export const statusBoxOf: StatusBoxOf = (facts) => ({
  head: HEAD[facts.phase],
  hue: HUE[HEAD[facts.phase]],
  runEnd: facts.applyAt === 'run-end',
});

/**
 * Whether an object's fold stands open: in the chat, which draws no whole diff, one that widens access while the proposal waits on
 * the person; on the page, where the whole diff stands beside it, none.
 * @public tsverify proves it through this export.
 * @param facts The form the fold is drawn in, the proposal's phase and what the object's change does to access.
 */
export const foldedOpen: FoldedOpen = (facts) => facts.form === 'chat' && PROPOSAL_OFFERS[facts.phase].approve && facts.access === 'widens';

/** Whether each phase's diffs are against what an object was, not what it is: only a stale proposal's. */
const STALE: Record<ProposalPhase, boolean> = {
  waiting: false,
  approved: false,
  applying: false,
  applied: false,
  declined: false,
  stale: true,
  dropped: false,
  failed: false,
};

/**
 * Whether a proposal in `phase` says at its diffs that they may no longer apply.
 * @param phase The proposal's phase.
 */
export const staleAtDiffs = (phase: ProposalPhase) => STALE[phase];

/** How a proposal's message is drawn: in the failure colour, muted, or not at all. */
type MessageTone = 'failure' | 'muted' | 'none';

/**
 * How each phase's message is drawn: a failed proposal's says why, in the failure colour; an applied one's says what its tag says, so
 * it is not drawn.
 */
const MESSAGE_TONE: Record<ProposalPhase, MessageTone> = {
  waiting: 'muted',
  approved: 'muted',
  applying: 'muted',
  applied: 'none',
  declined: 'muted',
  stale: 'muted',
  dropped: 'muted',
  failed: 'failure',
};

/**
 * How a proposal in `phase` draws its message, where it has one: the Proposals list's row and the proposal's page read it alike.
 * @param phase The proposal's phase.
 */
export const messageToneOf = (phase: ProposalPhase) => MESSAGE_TONE[phase];

/**
 * What is said of why a proposal stands where it does: the words of who declined it, where they gave some, else the machinery's sentence.
 * @param status The proposal's status, as its page or the list reads it.
 */
export const proposalSaid = ({ declinedBy, message }: Pick<ProposalStatus, 'declinedBy' | 'message'>) => declinedBy?.message ?? message;
