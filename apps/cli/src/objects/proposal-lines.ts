/**
 * A proposal as `nemia propose` and `nemia proposals approve|decline` print it, in a file of its own so the runners of the moved commands
 * reach it without the client's verbs, which reach them back.
 */
import { actorWords, type ApprovedByOf, type DeclinedBy, decidedWords, OWNER_USER, PROPOSAL_OFFERS, type Proposal } from 'objects';

/** Who answered the proposal and whose decision they say it was: `approved by owner · own decision`. */
const answerLine = (word: string, by: ApprovedByOf | DeclinedBy | undefined) => {
  if (by === undefined) return '';
  const who = actorWords(by.agent === undefined ? { kind: 'user', user: by.user ?? OWNER_USER } : { kind: 'agent', agent: by.agent });
  return `  ${word} by ${who} · ${decidedWords(by.decided)}\n`;
};

/**
 * A proposal as the person reads it: its name and phase, whether it widens access, who answered it and whose decision they say it was, its
 * page on the board, and, while it waits, the line that approves it.
 * @param proposal The proposal as the api answers it.
 * @param namespace The factory it was asked in, named where the proposal's metadata names none.
 */
export const proposalLines = (proposal: Pick<Proposal, 'metadata' | 'status'>, namespace: string) => {
  const factory = proposal.metadata.namespace ?? namespace;
  const { name } = proposal.metadata;
  const widens = proposal.status.widens ? ' (widens access)' : '';
  const next = PROPOSAL_OFFERS[proposal.status.phase].approve ? `  approve: nemia proposals approve ${name} -n ${factory}\n` : '';
  const answered = answerLine('approved', proposal.status.approvedBy) + answerLine('declined', proposal.status.declinedBy);
  const board = `  board: /factories/${encodeURIComponent(factory)}/proposals/${encodeURIComponent(name)}\n`;
  return `proposals/${name} ${proposal.status.phase}${widens}\n${answered}${board}${next}`;
};
