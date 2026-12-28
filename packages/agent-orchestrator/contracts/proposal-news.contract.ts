/**
 * What the feed says of a proposal as it is filed or moved (agent-orchestrator, src/proposal/news.ts, `proposalNews`): the reason its line
 * names, whether the line waits on a person, and whether it says the change is applied later, at the end of the proposal's run; none where
 * the feed is owed no line.
 *
 * The Proposal door (`src/proposal/proposal.store.ts`), the one writer of a proposal's phase, asks it at each write and writes the line it
 * names in the transaction of that write, so a move is said once or did not happen. It is asked of a filing and of every event of the
 * machine (`ProposalEvent`), so an event added there has no news until this file says one.
 *
 * The laws are a person's: whatever leaves a proposal waiting asks them for it; each answer to it and each end of it is said; one that did
 * not apply is told apart from one that did, and waits on a person where someone must propose again, which a run called off asks of nobody;
 * and the one move that is not said is an apply's claim, which its own end follows at once. The wait is said here and not read off the
 * reason, since `NotApplied` waits or not by what kept the proposal from applying. Which reasons are warnings is the feed's table
 * (`src/feed/reason.ts`), and the words of a line are the code's: a test holds each.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ProposalEvent } from './proposal-machine.contract.ts';

/** What a proposal's line can be of: its filing, to wait on an approval, or an event of its machine. */
export type ProposalHappening = 'file' | ProposalEvent;

/** The feed's reasons a proposal's line can name, each a code of the feed's table. */
export type ProposalReason = 'AwaitingApproval' | 'Approved' | 'Declined' | 'Applied' | 'NotApplied' | 'ApprovalLapsed';

/** When a proposal applies, as its line reads it: at its approval, or at the end of the run that proposed it. */
export type ProposalApplies = 'approval' | 'run-end';

/** What a line says of a proposal: its reason, whether it waits on a person, and whether its change waits for the end of its run. */
export type ProposalNews = { readonly reason: ProposalReason; readonly waitsOnPerson: boolean; readonly atRunEnd: boolean };

/** Whether the news is a line of `reason`. */
const says = (news: ProposalNews | null, reason: ProposalReason) => news !== null && news.reason === reason;

/** Whether the proposal is left for a person to act on: to approve it, or, where it failed for good or went stale, to propose it again. */
const leftToAPerson = (happening: ProposalHappening) =>
  happening === 'file' || happening === 'lapse' || happening === 'fail' || happening === 'interrupt' || happening === 'stale';

const proposalNewsSpec = spec<(happening: ProposalHappening, applies: ProposalApplies) => ProposalNews | null>({
  ensures: {
    aFiledProposalAsksForItsApproval: {
      description: 'A proposal is said to await approval exactly when it is filed to wait on one',
      condition: ({ input: [happening], output }) => says(output, 'AwaitingApproval') === (happening === 'file'),
    },
    aLapsedApprovalIsAskedForAgain: {
      description: 'An approval is said to have lapsed exactly when the proposal goes back to wait on a person',
      condition: ({ input: [happening], output }) => says(output, 'ApprovalLapsed') === (happening === 'lapse'),
    },
    anApprovalIsSaid: {
      description: 'A proposal is said approved exactly when it is approved',
      condition: ({ input: [happening], output }) => says(output, 'Approved') === (happening === 'approve'),
    },
    aDeclineIsSaid: {
      description: 'A proposal is said declined exactly when it is declined',
      condition: ({ input: [happening], output }) => says(output, 'Declined') === (happening === 'decline'),
    },
    appliedOnlyOnceEveryObjectIsWritten: {
      description: 'A proposal is said applied exactly when every object of it was written, never at its approval or its claim',
      condition: ({ input: [happening], output }) => says(output, 'Applied') === (happening === 'apply'),
    },
    whatEndsItUnappliedIsSaid: {
      description:
        'An approved proposal is said not applied exactly when a write was refused, its process ended, an object moved, or its run was called off',
      condition: ({ input: [happening], output }) =>
        says(output, 'NotApplied') ===
        (happening === 'fail' || happening === 'interrupt' || happening === 'stale' || happening === 'drop'),
    },
    onlyAClaimIsNotSaid: {
      description: 'Every move of a proposal is said but the claim of an apply, whose end is said',
      condition: ({ input: [happening], output }) => (output === null) === (happening === 'claim'),
    },
    itWaitsWhereSomeoneMustAct: {
      description:
        'A line waits on a person exactly where they must approve the proposal, or propose again what a refused write, an ended process or a moved object kept from applying; one dropped with its run waits on nobody',
      condition: ({ input: [happening], output }) => output === null || output.waitsOnPerson === leftToAPerson(happening),
    },
    anApprovalSaysItWaitsForTheRunsEnd: {
      description: 'A line says the change waits for the end of its run exactly where it is the approval of one that applies then',
      condition: ({ input: [happening, applies], output }) =>
        output === null || output.atRunEnd === (happening === 'approve' && applies === 'run-end'),
    },
  },
});

/** `proposalNews`'s type, which `src/proposal/news.ts` takes: it then imports nothing of tsverify. */
export type ProposalNewsOf = Implementation<typeof proposalNewsSpec>;
