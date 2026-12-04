/**
 * What the board decides of a factory's proposals: the order the factory page lists them in (`proposalBefore`, `proposalsInOrder`), proved
 * by `contracts/proposal.contract.ts`. Which of Approve and Decline a phase offers is objects' `PROPOSAL_OFFERS`. Pure.
 */
import { PROPOSAL_OFFERS, type ProposalPhase } from 'objects';
import type { ProposalBefore, ProposalOrderFacts } from '../../contracts/proposal.contract.ts';

/**
 * What waits on the person first, then the newer of one kind first; even where nothing tells them apart.
 * @public tsverify proves it through this export.
 * @param a The facts of the first proposal: whether it waits on the person, and when it was made.
 * @param b The facts of the second proposal, as the first's.
 */
export const proposalBefore: ProposalBefore = (a: ProposalOrderFacts, b: ProposalOrderFacts) => {
  if (a.waiting !== b.waiting) return a.waiting ? -1 : 1;
  if (a.at === b.at) return 0;
  return a.at > b.at ? -1 : 1;
};

/** What the order is read off: a proposal's phase and when it was made, as its list's row says them. */
type Ordered = { readonly phase: ProposalPhase; readonly creationTimestamp: string };

/** What the order reads of `proposal`: whether it waits, and when it was made (none read as the oldest). */
const orderFactsOf = (proposal: Ordered) => {
  const at = Date.parse(proposal.creationTimestamp);
  return { waiting: PROPOSAL_OFFERS[proposal.phase].approve, at: Number.isFinite(at) && at >= 0 ? at : 0 };
};

/**
 * `list` in the order the factory page lists it (`proposalBefore`), a new array; the api's order kept where nothing tells two apart.
 * @param list The factory's proposals, as the rows of their list (`ProposalRow`), in the api's order.
 */
export const proposalsInOrder = <P extends Ordered>(list: readonly P[]) =>
  [...list].sort((a, b) => proposalBefore(orderFactsOf(a), orderFactsOf(b)));

/**
 * The hue a proposal's *Widens access* mark and its widening changes are drawn in: `yours` while it waits on the person, who judges it,
 * and grey once it is judged, since `yours` says only what waits on them.
 * @param phase The proposal's phase.
 */
export const widensHue = (phase: ProposalPhase) => (PROPOSAL_OFFERS[phase].approve ? 'yours' : 'grey');
