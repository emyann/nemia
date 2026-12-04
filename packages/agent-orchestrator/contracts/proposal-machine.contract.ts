/**
 * A proposal's phases as a machine (agent-orchestrator, src/proposal/machine.ts): what an event does to a proposal in each phase
 * (`proposalMove`). The phase is the one the proposal's record holds, read with the revision it is at; the Proposal door
 * (`src/proposal/proposal.store.ts`) asks this function before each write and writes the phase it answers at that revision, so a move
 * it refuses is one nothing writes, and a move from a phase the record has left is the revision's `Conflict`. The laws below say every
 * answer it gives, so the result is open nowhere; the door's walks take each phase through each event against the keyspace.
 *
 * The machine's events are declared here and taken by the code; its phases are objects' (`ProposalPhase`), so this file reads nothing
 * of `src` and stands before the code does.
 *
 * The laws are a person's: a proposal is approved only while it waits; one apply at a time claims an approval before it writes an object,
 * and once claimed the proposal is no longer declined, so a decline never leaves the objects written; a claim ends applied, failed, or,
 * where the process that held it ended, failed; a pass moves only an approval it has not claimed; and a proposal that ended is moved by
 * nothing.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ProposalPhase } from 'objects';

/**
 * What moves a proposal: the person's or an agent's approval (`approve`); the person's decline (`decline`); an apply's claim, written
 * before it writes any object (`claim`); every object written (`apply`); a write refused midway (`fail`); the end of the process that
 * held the claim, seen by a pass (`interrupt`); and the three a pass makes of an approval instead of applying it (`proposalApply`): an
 * object moved since it was read (`stale`), an agent's approval no longer held (`lapse`), its run called off (`drop`).
 */
export type ProposalEvent = 'approve' | 'decline' | 'claim' | 'apply' | 'fail' | 'interrupt' | 'stale' | 'lapse' | 'drop';

/** What an event does to a proposal in a phase: moves it to another, or is refused (the door's `Conflict`). */
export type ProposalMove = { readonly kind: 'edge'; readonly to: ProposalPhase } | { readonly kind: 'refused' };

/** Whether `move` is the move to `phase`. */
const goesTo = (move: ProposalMove, phase: ProposalPhase) => move.kind === 'edge' && move.to === phase;

/** Whether `move` is the move to `phase` where `takes` holds, and refused where it does not. */
const exactly = (move: ProposalMove, takes: boolean, phase: ProposalPhase) => (takes ? goesTo(move, phase) : move.kind === 'refused');

const proposalMoveSpec = spec<(from: ProposalPhase, event: ProposalEvent) => ProposalMove>({
  ensures: {
    approvedOnlyWhileItWaits: {
      description: 'An approval moves a waiting proposal to approved, and is refused in every other phase',
      condition: ({ input: [from, event], output }) => event !== 'approve' || exactly(output, from === 'waiting', 'approved'),
    },
    declinedOnlyBeforeItIsClaimed: {
      description:
        'A decline moves a proposal that waits or stands approved to declined, and is refused once an apply claimed it: a decline never leaves its objects written',
      condition: ({ input: [from, event], output }) =>
        event !== 'decline' || exactly(output, from === 'waiting' || from === 'approved', 'declined'),
    },
    oneApplyClaimsAnApproval: {
      description:
        'An apply claims an approved proposal before it writes an object, and a proposal already claimed or not approved is refused',
      condition: ({ input: [from, event], output }) => event !== 'claim' || exactly(output, from === 'approved', 'applying'),
    },
    appliedOnlyByItsClaim: {
      description: 'A proposal is applied only from the claim that wrote its objects',
      condition: ({ input: [from, event], output }) => event !== 'apply' || exactly(output, from === 'applying', 'applied'),
    },
    aRefusedWriteFailsTheClaim: {
      description: 'A write refused midway fails the claim that made it, and nothing else',
      condition: ({ input: [from, event], output }) => event !== 'fail' || exactly(output, from === 'applying', 'failed'),
    },
    aClaimWhoseHolderEndedFails: {
      description: 'A claim whose process ended fails, since what it wrote is not known, and only a claim is interrupted',
      condition: ({ input: [from, event], output }) => event !== 'interrupt' || exactly(output, from === 'applying', 'failed'),
    },
    aPassMovesOnlyAnUnclaimedApproval: {
      description:
        'A pass marks stale, sends back to the person, or drops an approved proposal, never one an apply claimed or one that does not stand approved',
      condition: ({ input: [from, event], output }) =>
        (event !== 'stale' && event !== 'lapse' && event !== 'drop') ||
        exactly(output, from === 'approved', event === 'stale' ? 'stale' : event === 'lapse' ? 'waiting' : 'dropped'),
    },
    anEndedProposalIsMovedByNothing: {
      description: 'A proposal applied, declined, stale, dropped or failed is refused every event',
      condition: ({ input: [from], output }) =>
        (from !== 'applied' && from !== 'declined' && from !== 'stale' && from !== 'dropped' && from !== 'failed') ||
        output.kind === 'refused',
    },
  },
});

/** `proposalMove`'s type, which `src/proposal/machine.ts` takes: it then imports nothing of tsverify. */
export type ProposalMoved = Implementation<typeof proposalMoveSpec>;
