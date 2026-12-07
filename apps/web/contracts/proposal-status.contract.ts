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

/** The heading each phase's Status box carries: Waiting while it waits, Failed once it failed, Status in every other phase. */
const HEAD_OF = {
  waiting: 'waiting',
  approved: 'status',
  applying: 'status',
  applied: 'status',
  declined: 'status',
  stale: 'status',
  dropped: 'status',
  failed: 'failed',
} as const satisfies Record<ProposalPhase, StatusHead>;

/** The hue each heading is framed and headed in. */
const HUE_OF = { waiting: 'yours', failed: 'failure', status: 'none' } as const satisfies Record<StatusHead, StatusHue>;

const statusBoxSpec = spec<(facts: StatusFacts) => StatusBox>({
  ensures: {
    headedByPhase: {
      description:
        'The box is headed Waiting exactly while the proposal waits on the person, Failed exactly when it failed, and Status otherwise',
      condition: ({ input: [facts], output }) => output.head === HEAD_OF[facts.phase],
    },
    hueFollowsHead: {
      description:
        "The box is in the person's yellow exactly when it is headed Waiting, in the failure hue exactly when headed Failed, and has none otherwise: yellow says only what waits on them",
      condition: ({ output }) => output.hue === HUE_OF[output.head],
    },
    runEndOnlyForRunEnd: {
      description:
        'The box says the proposal applies when its run ends well exactly when it applies at its run’s end: a proposal that applies at approval says nothing of when, the default',
      condition: ({ input: [facts], output }) => output.runEnd === (facts.applyAt === 'run-end'),
    },
  },
});
export type StatusBoxOf = Implementation<typeof statusBoxSpec>;

/** The form a fold is drawn in: the page, whose whole diffs stand just under it, or the chat, which draws none. */
export type FoldForm = 'page' | 'chat';

/** What an object's fold is read off: the form it is drawn in, the proposal's phase, and what the object's change does to access. */
export type FoldFacts = { form: FoldForm; phase: ProposalPhase; access: AccessChange };

/** Whether each phase waits on the person, who judges what waits. */
const WAITS_ON_PERSON = {
  waiting: true,
  approved: false,
  applying: false,
  applied: false,
  declined: false,
  stale: false,
  dropped: false,
  failed: false,
} as const satisfies Record<ProposalPhase, boolean>;

const foldedOpenSpec = spec<(facts: FoldFacts) => boolean>({
  ensures: {
    opensWhatWidensWhileItWaits: {
      description:
        'Where no whole diff is beside it (the chat), an object whose change widens access stands open while the proposal waits on the person: it is what they judge',
      condition: ({ input: [facts], output }) =>
        !(facts.form === 'chat' && WAITS_ON_PERSON[facts.phase] && facts.access === 'widens') || output,
    },
    foldsEveryOther: {
      description:
        'Every other object stands folded: one that does not widen access, any object once the proposal no longer waits, and every object on the page, whose whole diffs stand under the folds',
      condition: ({ input: [facts], output }) =>
        facts.form === 'chat' && WAITS_ON_PERSON[facts.phase] && facts.access === 'widens' ? true : !output,
    },
  },
});
export type FoldedOpen = Implementation<typeof foldedOpenSpec>;
