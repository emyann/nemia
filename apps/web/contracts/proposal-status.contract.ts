/**
 * What a proposal's page says of where it stands (apps/web, src/lib/proposalStatus.ts), in its Status box beside the diffs and above
 * them where the page is narrow: `statusBoxOf`, the box's heading and its hue, and whether it says the proposal applies when the run
 * that proposed it ends well; and `foldedOpen`, whether an object's fold in the short list of changes stands open as the narrow
 * page or her chat first draws it. Which of Approve, Decline and Propose undo the box holds is objects' `PROPOSAL_OFFERS`, not this.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { AccessChange, ApplyAt, ProposalPhase } from 'objects';

/** What the Status box is read off: the proposal's phase, and when it applies (`approval` where its spec says none). */
export type StatusFacts = { phase: ProposalPhase; applyAt: ApplyAt };

/** The Status box's heading, one word: Waiting while it waits on the person, Failed once it failed, else Status. */
export type StatusHead = 'waiting' | 'failed' | 'status';

/** The hue the Status box is framed and headed in: the person's yellow, the failure hue, or none. */
export type StatusHue = 'yours' | 'failure' | 'none';

/** The Status box: its heading, its hue, and whether it says the proposal applies when its run ends well, the run linked. */
export type StatusBox = { head: StatusHead; hue: StatusHue; runEnd: boolean };

const statusBoxSpec = spec<(facts: StatusFacts) => StatusBox>({
  ensures: {
    waitingWhileItWaits: {
      description: 'The box is headed Waiting exactly while the proposal waits on the person',
      condition: ({ input: [facts], output }) => (output.head === 'waiting') === (facts.phase === 'waiting'),
    },
    failedOnceItFailed: {
      description: 'The box is headed Failed exactly when the proposal failed',
      condition: ({ input: [facts], output }) => (output.head === 'failed') === (facts.phase === 'failed'),
    },
    yoursOnlyWhileItWaits: {
      description: "The box is in the person's yellow exactly when it is headed Waiting: yellow says only what waits on them",
      condition: ({ output }) => (output.hue === 'yours') === (output.head === 'waiting'),
    },
    failureHueOnlyWhenFailed: {
      description: 'The box is in the failure hue exactly when it is headed Failed',
      condition: ({ output }) => (output.hue === 'failure') === (output.head === 'failed'),
    },
    runEndOnlyForRunEnd: {
      description:
        'The box says the proposal applies when its run ends well exactly when it applies at its run’s end: a proposal that applies at approval says nothing of when, the default',
      condition: ({ input: [facts], output }) => output.runEnd === (facts.applyAt === 'run-end'),
    },
  },
});
export type StatusBoxOf = Implementation<typeof statusBoxSpec>;

/** What an object's fold is read off: the proposal's phase, and what the object's change does to access. */
export type FoldFacts = { phase: ProposalPhase; access: AccessChange };

const foldedOpenSpec = spec<(facts: FoldFacts) => boolean>({
  ensures: {
    opensWhatWidensWhileItWaits: {
      description: 'An object whose change widens access stands open while the proposal waits on the person: it is what they judge',
      condition: ({ input: [facts], output }) => !(facts.phase === 'waiting' && facts.access === 'widens') || output,
    },
    foldsEveryOther: {
      description: 'Every other object stands folded: one that does not widen access, and any object once the proposal no longer waits',
      condition: ({ input: [facts], output }) => (facts.phase === 'waiting' && facts.access === 'widens' ? true : !output),
    },
  },
});
export type FoldedOpen = Implementation<typeof foldedOpenSpec>;
