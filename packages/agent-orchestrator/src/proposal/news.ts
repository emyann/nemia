/**
 * What the feed says of a proposal as it is filed or moved: `proposalNews`, the reason and the wait of each happening (typed by
 * `contracts/proposal-news.contract.ts`, which proves every answer it gives), and `proposalLine`, the line in a person's words. The
 * Proposal door (`proposal.store.ts`) asks at each write and writes the line in that write's transaction. Pure.
 */
import { actorWords, OWNER_USER, type Actor, type Proposal } from 'objects';
import type { ProposalHappening, ProposalNews, ProposalNewsOf, ProposalReason } from '../../contracts/proposal-news.contract.ts';
import { LINE_WORDS, upgraded, type ProposalLine } from '../feed/index.ts';

export type { ProposalHappening } from '../../contracts/proposal-news.contract.ts';

/** Each happening's reason and whether it waits on a person; none for the claim of an apply, whose end is said. */
const NEWS: Readonly<Record<ProposalHappening, Omit<ProposalNews, 'atRunEnd'> | null>> = {
  file: { reason: 'AwaitingApproval', waitsOnPerson: true },
  approve: { reason: 'Approved', waitsOnPerson: false },
  decline: { reason: 'Declined', waitsOnPerson: false },
  claim: null,
  apply: { reason: 'Applied', waitsOnPerson: false },
  fail: { reason: 'NotApplied', waitsOnPerson: true },
  interrupt: { reason: 'NotApplied', waitsOnPerson: true },
  stale: { reason: 'NotApplied', waitsOnPerson: true },
  lapse: { reason: 'ApprovalLapsed', waitsOnPerson: true },
  drop: { reason: 'NotApplied', waitsOnPerson: false },
};

/**
 * What the feed says of a proposal as it is filed or moved, or none where it owes no line.
 * @public its contract proves it, typed by `ProposalNewsOf`.
 * @param happening What happened to it: its filing, or an event of its machine.
 * @param applies When it applies: at its approval, or at the end of the run that proposed it.
 */
export const proposalNews: ProposalNewsOf = (happening, applies) => {
  const news = NEWS[happening];
  if (news === null) return null;
  return { reason: news.reason, waitsOnPerson: news.waitsOnPerson, atRunEnd: happening === 'approve' && applies === 'run-end' };
};

/** Who `by` names, as an actor: the agent where one is named, else the user, the owner where the record names none. */
const actorOf = (by: { readonly user?: string | undefined; readonly agent?: string | undefined }) =>
  (by.agent === undefined ? { kind: 'user', user: by.user ?? OWNER_USER } : { kind: 'agent', agent: by.agent }) satisfies Actor;

/** What a note says after the proposal's title, each part none where it has nothing to say. */
type Notes = (proposal: Proposal, atRunEnd: boolean) => readonly (string | undefined)[];

/** The command that approves `proposal`. */
const approveIt = ({ metadata: { name, namespace } }: Proposal) => `approve it: nemia proposals approve ${name} -n ${namespace ?? ''}`;

/** Who `by` names, in words: `by owner`; none where the record names nobody. */
const byWords = (by: Parameters<typeof actorOf>[0] | undefined) => (by === undefined ? undefined : `by ${actorWords(actorOf(by))}`);

/** What each line of a proposal says after its title. */
const NOTES: Readonly<Record<ProposalReason, Notes>> = {
  AwaitingApproval: (proposal) => {
    const { proposedBy, widens } = proposal.status;
    const { run, step } = proposedBy;
    const from: Actor = { ...actorOf(proposedBy), ...(run === undefined ? {} : { run }), ...(step === undefined ? {} : { step }) };
    return [`proposed by ${actorWords(from)}`, widens ? 'widens access' : undefined, approveIt(proposal)];
  },
  Approved: ({ status: { approvedBy, proposedBy } }, atRunEnd) => [
    byWords(approvedBy),
    atRunEnd && proposedBy.run !== undefined ? `applies once its run ${proposedBy.run} succeeds` : undefined,
  ],
  Declined: ({ status }) => [byWords(status.declinedBy), status.declinedBy?.message],
  Applied: () => [],
  NotApplied: ({ status }) => [status.message],
  ApprovalLapsed: (proposal) => [proposal.status.message, approveIt(proposal)],
};

/** Who answered `proposal`, on the line that says the answer, and whose decision it was where they said; none on any other line. */
const answeredBy = ({ status }: Proposal, reason: ProposalReason) =>
  reason === 'Approved' ? status.approvedBy : reason === 'Declined' ? status.declinedBy : undefined;

/**
 * The line the feed is owed of `proposal`, stamped (`upgraded`): its title, then who, why or what to do; its `waits` the news's. None
 * where the happening is not said.
 * @param proposal The proposal as the write leaves it.
 * @param happening What the write is: its filing, or the event that moved it.
 * @param at When it is written, an ISO time.
 */
export function proposalLine(proposal: Proposal, happening: ProposalHappening, at: string) {
  const news = proposalNews(happening, proposal.spec.applyAt ?? 'approval');
  if (news === null) return undefined;
  const { name, namespace } = proposal.metadata;
  const { run, step, agent } = proposal.status.proposedBy;
  const by = answeredBy(proposal, news.reason);
  const notes = [proposal.spec.title, ...NOTES[news.reason](proposal, news.atRunEnd)];
  return upgraded({
    at,
    proposal: name,
    word: LINE_WORDS[news.reason],
    note: notes.flatMap((said) => (said === undefined || said === '' ? [] : [said.trim().replace(/\s+/g, ' ')])).join(' · '),
    ...(by === undefined ? {} : { actor: actorOf(by) }),
    ...(by?.decided === undefined ? {} : { decided: by.decided }),
    involved: { kind: 'Proposal', name },
    labels: {
      ...(namespace === undefined ? {} : { factory: namespace }),
      ...(run === undefined ? {} : { run }),
      ...(step === undefined ? {} : { step }),
      ...(agent === undefined ? {} : { agent }),
    },
    reason: news.reason,
    ...(news.waitsOnPerson ? { waits: 'person' as const } : {}),
  }) as ProposalLine;
}
