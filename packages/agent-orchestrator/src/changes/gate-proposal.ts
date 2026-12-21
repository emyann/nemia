/**
 * The move a gate's answer makes on a definition item's proposal, proved by `contracts/gate-proposal.contract.ts`: it only picks the
 * proposal machine's existing event (`src/proposal/machine.ts`), which stays the proposal's alone. Pure.
 */
import type { ProposalPhase } from 'objects';
import type { GateProposalMove } from '../../contracts/gate-proposal.contract.ts';

/** The phase a proposal is filed in, and the only one the gate moves it from (`src/proposal/machine.ts`'s `PROPOSAL_INITIAL`). */
const WAITING = 'waiting' satisfies ProposalPhase;

/**
 * What the applying node does for one definition item.
 * @param choice What the answers say of the item: apply, decline or unanswered.
 * @param phase The phase of the proposal filed for the item, or null where none is filed.
 */
export const gateProposalMove: GateProposalMove = (choice, phase) => {
  if (phase !== null && phase !== WAITING) return { kind: 'settled', phase };
  if (choice === 'unanswered') return { kind: 'left' };
  if (choice === 'apply') return phase === null ? { kind: 'file' } : { kind: 'move', event: 'approve' };
  return phase === null ? { kind: 'declined' } : { kind: 'move', event: 'decline' };
};
