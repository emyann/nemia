/**
 * A proposal as `nemia propose` and `nemia proposals approve|decline` print it, in a file of its own so the runners of the moved commands
 * reach it without the client's verbs, which reach them back.
 */
import { PROPOSAL_OFFERS, type Proposal } from 'objects';

/**
 * A proposal as the person reads it: its name and phase, whether it widens access, its page on the board, and, while it waits, the line
 * that approves it.
 * @param proposal The proposal as the api answers it.
 * @param namespace The factory it was asked in, named where the proposal's metadata names none.
 */
export const proposalLines = (proposal: Pick<Proposal, 'metadata' | 'status'>, namespace: string) => {
  const factory = proposal.metadata.namespace ?? namespace;
  const { name } = proposal.metadata;
  const widens = proposal.status.widens ? ' (widens access)' : '';
  const next = PROPOSAL_OFFERS[proposal.status.phase].approve ? `  approve: nemia proposals approve ${name} -n ${factory}\n` : '';
  const board = `  board: /factories/${encodeURIComponent(factory)}/proposals/${encodeURIComponent(name)}\n`;
  return `proposals/${name} ${proposal.status.phase}${widens}\n${board}${next}`;
};
