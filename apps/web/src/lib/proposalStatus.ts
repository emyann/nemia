/**
 * What a proposal's page decides of its Status box and its folds (`ProposalCard`, `ProposalChanges`), proved by
 * `contracts/proposal-status.contract.ts`. Which of Approve, Decline and Propose undo a phase offers is objects' `PROPOSAL_OFFERS`. Pure.
 */
import type { FoldedOpen, StatusBoxOf } from '../../contracts/proposal-status.contract.ts';

/**
 * The Status box's heading, its hue, and whether it says the proposal applies when its run ends well.
 * @public tsverify proves it through this export.
 * @param facts The proposal's phase and when it applies.
 */
export const statusBoxOf: StatusBoxOf = (facts) => {
  if (facts.phase === 'waiting') return { head: 'waiting', hue: 'yours', runEnd: facts.applyAt === 'run-end' };
  if (facts.phase === 'failed') return { head: 'failed', hue: 'failure', runEnd: facts.applyAt === 'run-end' };
  return { head: 'status', hue: 'none', runEnd: facts.applyAt === 'run-end' };
};

/**
 * Whether an object's fold stands open: one that widens access while the proposal waits, no other.
 * @public tsverify proves it through this export.
 * @param facts The proposal's phase and what the object's change does to access.
 */
export const foldedOpen: FoldedOpen = (facts) => facts.phase === 'waiting' && facts.access === 'widens';
