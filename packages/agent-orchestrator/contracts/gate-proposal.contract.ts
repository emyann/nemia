/**
 * How a person's answer at a gate on a definition item (an item of kind `Proposal`) moves its proposal through the proposal machine
 * (agent-orchestrator, src/changes/gate-proposal.ts): the applying node behind the gate reads the item's choice (`changesChosen`,
 * `contracts/change-choice.contract.ts`) and the phase of the proposal it filed for the item, none where it has filed none yet, and
 * hands both here; it then files the proposal, makes the machine's move (`proposalMove`, `contracts/proposal-machine.contract.ts`)
 * through the Proposal door, records the item settled at the phase the machine holds it in, or leaves it. Read afresh on every pass,
 * so a pass that died between filing and approving approves on the next, and nothing is filed or approved twice.
 *
 * The laws are a person's: a yes is the proposal's one approval, never a second one asked of the person; a no or no answer files
 * nothing and approves nothing; a proposal the machine has taken past waiting is moved by the gate no more.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ProposalPhase } from 'objects';
import type { ChangeChoice } from './change-choice.contract.ts';

/**
 * What the node does for one definition item: files its proposal (`file`: approved where the approver's roles grant it, else
 * waiting), makes the machine's move on it (`move`: `approve`
 * for a yes, `decline` for a no), records it settled at the phase the machine holds it in (`settled`), records it declined with no
 * proposal filed (`declined`), or leaves it unanswered (`left`).
 */
export type GateProposalStep =
  | { readonly kind: 'file' }
  | { readonly kind: 'move'; readonly event: 'approve' | 'decline' }
  | { readonly kind: 'settled'; readonly phase: ProposalPhase }
  | { readonly kind: 'declined' }
  | { readonly kind: 'left' };

/** The step is the machine's move `event`. */
const moves = (s: GateProposalStep, event: 'approve' | 'decline') => s.kind === 'move' && s.event === event;

/** The phase a proposal is filed in, and the only one the gate moves it from. */
const WAITING = 'waiting' satisfies ProposalPhase;

const gateProposalStepSpec = spec<(choice: ChangeChoice, phase: ProposalPhase | null) => GateProposalStep>({
  ensures: {
    aYesFilesWhatIsNotFiled: {
      description: 'A yes on an item with no proposal yet files its proposal',
      condition: ({ input: [choice, phase], output }) => !(choice === 'apply' && phase === null) || output.kind === 'file',
    },
    aYesIsTheProposalsOneApproval: {
      description:
        'The gate approves a proposal exactly when the person said yes and it waits: the approval the machine takes only from waiting',
      condition: ({ input: [choice, phase], output }) => moves(output, 'approve') === (choice === 'apply' && phase === WAITING),
    },
    aNoFilesNothing: {
      description: 'A no, or no answer, never files a proposal',
      condition: ({ input: [choice], output }) => choice === 'apply' || output.kind !== 'file',
    },
    aNoWithNothingFiledIsRecordedDeclined: {
      description: 'A no on an item with no proposal is recorded declined, with nothing filed',
      condition: ({ input: [choice, phase], output }) => !(choice === 'decline' && phase === null) || output.kind === 'declined',
    },
    aNoDeclinesAWaitingProposal: {
      description: 'The gate declines a proposal exactly when the person said no and it waits',
      condition: ({ input: [choice, phase], output }) => moves(output, 'decline') === (choice === 'decline' && phase === WAITING),
    },
    noAnswerLeavesWhatWaits: {
      description: 'A widening item no one answered is left, filed or not, while nothing moved it past waiting',
      condition: ({ input: [choice, phase], output }) =>
        !(choice === 'unanswered' && (phase === null || phase === WAITING)) || output.kind === 'left',
    },
    aProposalPastWaitingIsSettled: {
      description: 'A proposal the machine has taken past waiting is recorded at its phase, and the gate moves it no more',
      condition: ({ input: [, phase], output }) =>
        phase === null || phase === WAITING || (output.kind === 'settled' && output.phase === phase),
    },
  },
});
/** What the applying node does for one definition item, from the person's choice and the phase of the proposal it filed, if any. */
export type GateProposalMove = Implementation<typeof gateProposalStepSpec>;
