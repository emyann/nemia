import type { ProposalAct } from 'objects';

/** What a card node did to one definition item, in plain words. */
export const PROPOSAL_ACT_WORDS: Record<ProposalAct, string> = {
  approved: 'approved by your yes: its proposal says whether it applied',
  waiting: 'filed, waits for a person on the proposals page',
  declined: 'declined at the gate',
  stale: 'skipped: an object changed since the step read it',
  refused: 'refused by the proposal machinery',
  unanswered: 'left: it widens access and no one answered',
};
