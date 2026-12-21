import type { UpgradeOfferOf } from '../../contracts/upgrade-offer.contract.ts';

/**
 * What the press under an upgrade's preview offers, off the counts of the plan: held where a workflow would not load, else the press,
 * with the conflicts it leaves waiting.
 * @param counts How many workflows would not load once merged, and how many conflicts the merge has.
 */
export const upgradeOffer: UpgradeOfferOf = (counts) =>
  counts.breaks > 0
    ? { kind: 'held', breaks: counts.breaks }
    : counts.conflicts > 0
      ? { kind: 'conflicts', conflicts: counts.conflicts }
      : { kind: 'clean' };
