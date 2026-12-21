/**
 * Whether the reviewer's lists hold one card as his verdict on it asks (`packages/agent-orchestrator/workflows/stats-review/groom.ts`,
 * `listingOf`, run by
 * his check `groom` before his gate): the applying node after the gate acts on his `changes` list, each card item by its `action`
 * (`delete` removes, `patch` amends), as he signed it off, so the check holds each card in it to his verdict on it, to the version the
 * card stands at
 * when the check reads it, and, for an amendment, to his facts applied to its body as served. Pure: the check reads the card as the api
 * serves it and the verdict and the lists from the closeout, works out where the card is listed and whether the amended body is his
 * facts applied (`amendment`), and hands both here.
 *
 * It is the stats review's own part of the judgement; the generic applying node's own decision carries out the rest after the
 * gate (agent-orchestrator, `contracts/card-act.contract.ts`): a card is acted on only at the version the reviewer read, and the
 * check refuses before the gate a list that does not say what his verdicts say.
 *
 * The words of a refusal are the check's, never these laws': only which refusal is due.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A verdict's word, as the reviewer's closeout gives it, or `none` where no verdict names the card. */
export type GroomVerdict = 'done' | 'replaced' | 'stale' | 'standing' | 'none';

/** Where the reviewer listed the card: nowhere, once to remove (`action: delete`), once to amend (`action: patch`), or more than once. */
export type Listed = 'nowhere' | 'remove' | 'amend' | 'twice';

/** One card as the check reads it. */
export type Listing = {
  /** the reviewer's verdict on the card. */
  readonly verdict: GroomVerdict;
  /** The api serves the card in the run's factory, in play: still the inbox's to decide. */
  readonly inPlay: boolean;
  /** Where the reviewer listed it. */
  readonly listed: Listed;
  /** The `resourceVersion` the one item that lists it names; read only where it is listed once. */
  readonly versionRead: string;
  /** The `resourceVersion` the api serves the card at now; read only where it is in play. */
  readonly versionNow: string;
  /** The item's body is the card's body as served with each of the verdict's facts placed (`amendment`); read only on `amend`. */
  readonly bodyAsFacts: boolean;
};

/**
 * Whether the lists hold the card as the verdict asks: `holds`, or the refusal due: `twice` (listed more than once), `unasked` (listed,
 * and no verdict on a card in play asks an act), `unlisted` (an act asked, and listed nowhere), `misplaced` (listed in the list of the
 * other act), `moved` (listed where asked, at a version the card no longer stands at), `body` (amended at its version, with a body that is
 * not the facts applied).
 */
export type ListingVerdict = 'holds' | 'twice' | 'unasked' | 'unlisted' | 'misplaced' | 'moved' | 'body';

/** The list a card's verdict asks it in: a done or replaced card in play is removed, a stale one amended, any other in neither. */
const asked = (l: Listing) =>
  (!l.inPlay
    ? 'nowhere'
    : l.verdict === 'done' || l.verdict === 'replaced'
      ? 'remove'
      : l.verdict === 'stale'
        ? 'amend'
        : 'nowhere') satisfies Listed;

/** The card is listed once, in one list. */
const once = (l: Listing) => l.listed === 'remove' || l.listed === 'amend';

/** The card is listed once, in the list its verdict asks. */
const where = (l: Listing) => once(l) && l.listed === asked(l);

const listingOfSpec = spec<(listing: Listing) => ListingVerdict>({
  ensures: {
    aCardListedTwiceIsRefused: {
      description: 'A card listed more than once, in one list or in both, is refused as twice, and only such a card',
      condition: ({ input: [l], output }) => (output === 'twice') === (l.listed === 'twice'),
    },
    aCardNoVerdictAsksAnActOnIsNotListed: {
      description:
        'A card listed once that no verdict asks an act on (standing, no verdict, not in play, or no card of the factory) is refused as unasked, and only such a card',
      condition: ({ input: [l], output }) => (output === 'unasked') === (once(l) && asked(l) === 'nowhere'),
    },
    anActAskedIsListed: {
      description: 'A done, replaced or stale card in play listed nowhere is refused as unlisted, and only such a card',
      condition: ({ input: [l], output }) => (output === 'unlisted') === (l.listed === 'nowhere' && asked(l) !== 'nowhere'),
    },
    aCardIsListedForTheActItsVerdictAsks: {
      description: 'A card whose verdict asks one act, listed once in the list of the other, is refused as misplaced, and only such a card',
      condition: ({ input: [l], output }) => (output === 'misplaced') === (once(l) && asked(l) !== 'nowhere' && l.listed !== asked(l)),
    },
    anActIsAtTheVersionTheCardStandsAt: {
      description:
        'A card listed where its verdict asks, at a version that is not the one it stands at now, is refused as moved, and only such a card',
      condition: ({ input: [l], output }) => (output === 'moved') === (where(l) && l.versionRead !== l.versionNow),
    },
    anAmendmentIsTheFactsApplied: {
      description:
        'A stale card amended at the version it stands at, with a body that is not its facts applied to it, is refused as body, and only such a card',
      condition: ({ input: [l], output }) =>
        (output === 'body') === (where(l) && l.listed === 'amend' && l.versionRead === l.versionNow && !l.bodyAsFacts),
    },
    theListsHoldWhatTheVerdictsAsk: {
      description:
        'The card holds exactly where no act is asked and none listed, or it is listed once where its verdict asks, at the version it stands at, an amendment being its facts applied',
      condition: ({ input: [l], output }) =>
        (output === 'holds') ===
        ((l.listed === 'nowhere' && asked(l) === 'nowhere') ||
          (where(l) && l.versionRead === l.versionNow && (l.listed === 'remove' || l.bodyAsFacts))),
    },
  },
});

/** `listingOf`'s type, which the stats review's groom.ts takes: whether the reviewer's lists hold one card as his verdict on it asks. */
export type ListingOf = Implementation<typeof listingOfSpec>;
