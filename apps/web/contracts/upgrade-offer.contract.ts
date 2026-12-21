/**
 * What the press under an upgrade's preview offers (`upgradeOffer`, src/lib/upgradeOffer.ts), off the counts of the plan the api's dry
 * run answered (`FactoryUpgradePlan`): held where a workflow would not load once merged, so nothing is offered and the page says why;
 * else the press, which files the upgrade with the plan's digest, and the conflicts it leaves waiting for a choice, none for a clean one.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The counts of a plan the offer reads: how many workflows would not load once merged (`breaks`, its length, 0 where the plan has
 * none) and how many conflicts its merge has (`merge.conflicts`, its length).
 */
export type PlanCounts = { readonly breaks: number; readonly conflicts: number };

/**
 * What the press offers: `held`, no press, the breaks counted for the words that say why; `conflicts`, the press, the upgrade then
 * waiting on a choice for each conflict; `clean`, the press, merged on the daemon's next pass.
 */
export type UpgradeOffer =
  | { readonly kind: 'held'; readonly breaks: number }
  | { readonly kind: 'conflicts'; readonly conflicts: number }
  | { readonly kind: 'clean' };

/** Whether the offer gives the person the press. */
const pressable = (offer: UpgradeOffer) => offer.kind !== 'held';

const upgradeOfferSpec = spec<(counts: PlanCounts) => UpgradeOffer>({
  requires: ({ input: [c] }) => Number.isInteger(c.breaks) && c.breaks >= 0 && Number.isInteger(c.conflicts) && c.conflicts >= 0,
  ensures: {
    heldExactlyWhenBreaks: {
      description: 'The press is withheld exactly where a workflow would not load once merged',
      condition: ({ input: [c], output }) => pressable(output) === (c.breaks === 0),
    },
    heldCountsBreaks: {
      description: 'A held upgrade says how many workflows would not load',
      condition: ({ input: [c], output }) => (output.kind === 'held' ? output.breaks === c.breaks : true),
    },
    conflictsWhenAny: {
      description: 'An upgrade that loads but has conflicts is offered as one that waits on a choice for each',
      condition: ({ input: [c], output }) =>
        c.breaks === 0 && c.conflicts > 0 ? output.kind === 'conflicts' && output.conflicts === c.conflicts : true,
    },
    cleanWhenNone: {
      description: 'An upgrade with no break and no conflict is offered as clean',
      condition: ({ input: [c], output }) => (c.breaks === 0 && c.conflicts === 0 ? output.kind === 'clean' : true),
    },
  },
});

/** The offer under an upgrade's preview, from the counts of its plan. */
export type UpgradeOfferOf = Implementation<typeof upgradeOfferSpec>;
