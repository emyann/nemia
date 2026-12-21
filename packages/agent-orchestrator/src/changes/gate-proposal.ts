/**
 * The move a gate's answer makes on a definition item's proposal, proved by `contracts/gate-proposal.contract.ts`: it only picks the
 * proposal machine's existing event (`src/proposal/machine.ts`), which stays the proposal's alone. Pure.
 */
import { proposalMove } from '../proposal/machine.ts';
import type { GateProposalMove } from '../../contracts/gate-proposal.contract.ts';

/**
 * What the applying node does for one definition item.
 * @param choice What the answers say of the item: apply, decline or unanswered.
 * @param phase The phase of the proposal filed for the item, or null where none is filed.
 */
export const gateProposalMove: GateProposalMove = (choice, phase) => {
  if (phase !== null && proposalMove(phase, 'approve').kind === 'refused') return { kind: 'settled', phase };
  if (choice === 'unanswered') return { kind: 'left' };
  if (choice === 'apply') return phase === null ? { kind: 'file' } : { kind: 'move', event: 'approve' };
  return phase === null ? { kind: 'declined' } : { kind: 'move', event: 'decline' };
};
