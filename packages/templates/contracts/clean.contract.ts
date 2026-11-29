/**
 * What sdlc's janitor does to one card once a person approved Argus's verdicts (`packages/templates/sdlc/workflows/janitor/clean.ts`, the
 * command node `clean-inbox` after the gated step `argus`): `cleaningOf`, whether it removes the card, amends it, or skips it and why.
 * Pure: the node reads the plan the groom check wrote at the gate (`groom/plan.json`) and the card as the api serves it now, hands both
 * to it, and acts on its word.
 *
 * Level-triggered: the node carries nothing between runs. A card the node removed reads as gone, and one it amended reads with the body
 * the plan gave it, so the node run again on the same plan changes nothing more.
 *
 * The words of what is printed and reported — the card's title, the command run, the sentence of a skip — are the node's, never these
 * laws': only which act is due.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A verdict the groom check planned an act for: `done` and `replaced` remove the card, `stale` amends it. */
export type PlannedVerdict = 'done' | 'replaced' | 'stale';

/** One card's act as the groom check planned it, before the gate. */
export type Planned = {
  readonly verdict: PlannedVerdict;
  /** The card's `metadata.resourceVersion` as the groom check read it: the version the person approved an act on. */
  readonly resourceVersion: string;
  /** The body the amendment gives the card; read only where `verdict` is `stale`. */
  readonly body: string;
};

/** The card as the api serves it when the node runs. */
export type Served = {
  /** The api serves a card of that name in the factory. */
  readonly there: boolean;
  /** The card is in play: not started, so still the inbox's to decide. Read only where `there`. */
  readonly inPlay: boolean;
  /** Its `metadata.resourceVersion` now; read only where `there`. */
  readonly resourceVersion: string;
  /** Its `spec.body` now; read only where `there`. */
  readonly body: string;
};

/**
 * What the node does to the card: `remove` it, `amend` it (write the planned body back at the planned version), or skip it, saying why:
 * `gone` (no longer served), `out-of-play` (started since), `amended` (it already reads as the plan amends it), `written` (written since
 * the groom check read it, so the act the person approved is on a card that is no longer there).
 */
export type Cleaning = 'remove' | 'amend' | 'gone' | 'out-of-play' | 'amended' | 'written';

/** The card is gone. */
const gone = (s: Served) => !s.there;

/** The card is served, not started since. */
const open = (s: Served) => s.there && s.inPlay;

/** The card, served and in play, already reads as the plan's amendment of it. */
const amendedAlready = (p: Planned, s: Served) => open(s) && p.verdict === 'stale' && s.body === p.body;

/** The card, served and in play, is the one the person approved an act on: its version is the one the groom check read. */
const asRead = (p: Planned, s: Served) => open(s) && !amendedAlready(p, s) && s.resourceVersion === p.resourceVersion;

const cleaningOfSpec = spec<(planned: Planned, served: Served) => Cleaning>({
  ensures: {
    aCardGoneIsSkippedAsGone: {
      description: 'A card the api no longer serves is skipped as gone, and only such a card',
      condition: ({ input: [, s], output }) => (output === 'gone') === gone(s),
    },
    aCardStartedSinceIsSkipped: {
      description: 'A card served but no longer in play, started since the verdicts, is skipped as out of play, and only such a card',
      condition: ({ input: [, s], output }) => (output === 'out-of-play') === (s.there && !s.inPlay),
    },
    aStaleCardAlreadyAmendedIsLeft: {
      description:
        'A stale card in play whose body is already the one the plan gives it is skipped as amended, whatever its version, so a second run changes nothing',
      condition: ({ input: [p, s], output }) => (output === 'amended') === amendedAlready(p, s),
    },
    aCardWrittenSinceItWasReadIsSkipped: {
      description:
        'A card in play, not already amended, whose version is not the one the groom check read is skipped as written since, and only such a card',
      condition: ({ input: [p, s], output }) =>
        (output === 'written') === (open(s) && !amendedAlready(p, s) && s.resourceVersion !== p.resourceVersion),
    },
    aDoneOrReplacedCardAsReadIsRemoved: {
      description: 'A card judged done or replaced is removed exactly where it is in play at the version the groom check read',
      condition: ({ input: [p, s], output }) => (output === 'remove') === (asRead(p, s) && p.verdict !== 'stale'),
    },
    aStaleCardAsReadIsAmended: {
      description: 'A card judged stale is amended exactly where it is in play at the version the groom check read, and not yet amended',
      condition: ({ input: [p, s], output }) => (output === 'amend') === (asRead(p, s) && p.verdict === 'stale'),
    },
  },
});
export type CleaningOf = Implementation<typeof cleaningOfSpec>;
