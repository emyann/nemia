/**
 * A card's claim (agent-orchestrator, src/inbox/card-claim.ts): the one row of `card_claims` that says which run holds a card, named
 * `cards/<card>/claim` where a person reads it, written by the Run door alone. A run started from a card takes its claim in the
 * transaction that makes its record (`create`); a card node of that run sends the card back by releasing it (`release`), the row left
 * saying which run held it; a later start from the card takes a released claim over; forgetting the run that a claim names removes it.
 * Whether a card is started
 * is read from its claim, never from the runs that ever named it: a card is started while a run holds its claim unreleased. A card with
 * no claim at all — a store from before claims, or a run imported without one — keeps every run from it as holding it, as before.
 * Pure, read on every listing and every start, stored nowhere but in the claim itself.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A card's claim as the keyspace holds it: the run it names, and whether that run sent the card back (`released`). */
export type CardClaim = { readonly run: string; readonly released: boolean };

/** A run as its card's claim is read for it: its id, and the card it was started from (null for none). */
export type ClaimedRun = { readonly id: string; readonly card: string | null };

/** Whether the claim names the run and has not been released: the run holds its card. */
const holds = (claim: CardClaim | null, run: string) => claim !== null && claim.run === run && !claim.released;

const sentBackSpec = spec<(run: ClaimedRun, claim: CardClaim | null) => boolean>({
  ensures: {
    noCardNothingSent: {
      description: 'A run started from no card sent no card back',
      condition: ({ input: [run], output }) => run.card !== null || !output,
    },
    noClaimKeepsIt: {
      description: 'A run from a card that has no claim at all still holds it, as a store from before claims reads',
      condition: ({ input: [run, claim], output }) => run.card === null || claim !== null || !output,
    },
    releasedIsSentBack: {
      description: 'A run whose card’s claim names it and is released sent the card back',
      condition: ({ input: [run, claim], output }) =>
        !(run.card !== null && claim !== null && claim.run === run.id && claim.released) || output,
    },
    anotherHolderIsSentBack: {
      description: 'A run whose card’s claim names another run sent the card back: a later start took the claim over',
      condition: ({ input: [run, claim], output }) => !(run.card !== null && claim !== null && claim.run !== run.id) || output,
    },
    holderIsNotSentBack: {
      description: 'A run whose card’s claim names it, unreleased, holds the card',
      condition: ({ input: [run, claim], output }) => !(run.card !== null && holds(claim, run.id)) || !output,
    },
  },
});

/**
 * `sentBack`'s type, which src/inbox/card-claim.ts takes: whether a run started from a card sent that card back, read from the card's claim
 * (null where the card has none). A run that sent its card back stays in the card's history (`sentBackBy`) and is no longer its work.
 */
export type SentBack = Implementation<typeof sentBackSpec>;

/**
 * What a start from a card does with the card's claim, in the transaction that makes the run's record: `create` it where there is none,
 * `takeOver` a released one (the card was sent back), or `refused` where a run holds it (`cardStartedTwice`).
 */
export type ClaimOnStart = 'create' | 'takeOver' | 'refused';

const claimOnStartSpec = spec<(held: CardClaim | null) => ClaimOnStart>({
  ensures: {
    noneIsCreated: {
      description: 'A card with no claim has one created for the new run',
      condition: ({ input: [held], output }) => held !== null || output === 'create',
    },
    releasedIsTakenOver: {
      description: 'A card whose claim was released, sent back, is taken over by the new run',
      condition: ({ input: [held], output }) => held === null || !held.released || output === 'takeOver',
    },
    heldIsRefused: {
      description: 'A card a run holds unreleased is refused: one run per card at a time',
      condition: ({ input: [held], output }) => held === null || held.released || output === 'refused',
    },
  },
});

/** `claimOnStart`'s type, which src/inbox/card-claim.ts takes and both run stores' `create` follow. */
export type ClaimOnStartOf = Implementation<typeof claimOnStartSpec>;

/**
 * What a card node does for its run on a pass, read from the claim of the run's card: `send` — edit the card's labels, then release the
 * claim — while the run holds it or no claim stands at all; `adopt` once the claim is released or names another run, a pass that sent it
 * and died before writing `sent` on the node, which writes `sent` and edits nothing, so the labels are never edited twice.
 */
export type SendBackStep = 'send' | 'adopt';

const sendBackStepSpec = spec<(run: string, held: CardClaim | null) => SendBackStep>({
  ensures: {
    holderSends: {
      description: 'A run that holds its card’s claim, unreleased, sends the card back',
      condition: ({ input: [run, held], output }) => !holds(held, run) || output === 'send',
    },
    noClaimSends: {
      description: 'A run whose card has no claim at all sends the card back, writing the claim released',
      condition: ({ input: [, held], output }) => held !== null || output === 'send',
    },
    releasedIsAdopted: {
      description: 'A run whose card’s claim is already released, or names another run, only adopts what was done: it edits no label',
      condition: ({ input: [run, held], output }) => held === null || holds(held, run) || output === 'adopt',
    },
  },
});

/** `sendBackStep`'s type, which src/send/send.verb.ts takes: what a card node does on this pass. */
export type SendBackStepOf = Implementation<typeof sendBackStepSpec>;

/**
 * A step as a start reads it for the node that sends the run's own card back: its name, its `card:` (absent on any other step) and its
 * `forEach:` (absent on a node that acts on the run's own card).
 */
export type CardNodeRead = { readonly name: string; readonly card?: string; readonly forEach?: string };

/** The node sends the run's own card back: a `card: patch` with no list. */
const sendsBack = (s: CardNodeRead) => s.card === 'patch' && s.forEach === undefined;

const cardNodeRefusalSpec = spec<(steps: readonly CardNodeRead[], card: string | null) => string | null>({
  ensures: {
    fromACardNeverRefused: {
      description: 'A run started from a card is never refused for its send-back node',
      condition: ({ input: [, card], output }) => card === null || output === null,
    },
    refusedOnlyForASendBackNode: {
      description: 'A refusal names a send-back node of the workflow: a `card: patch` with no `forEach:`',
      condition: ({ input: [steps], output }) => output === null || steps.some((s) => s.name === output && sendsBack(s)),
    },
    cardlessWithASendBackNodeRefused: {
      description:
        'A run started from no card, of a workflow with a send-back node (`card: patch` with no `forEach:`), is refused: there would be no card to send back; a card node that works on the cards of a list (created, patched or deleted) is open to it',
      condition: ({ input: [steps, card], output }) => card !== null || !steps.some(sendsBack) || output !== null,
    },
  },
});

/**
 * `cardNodeRefusal`'s type, which src/start/start.verb.ts takes: the card node a run started from no card is refused for, by name, or
 * null where it is not.
 */
export type CardNodeRefusalOf = Implementation<typeof cardNodeRefusalSpec>;
