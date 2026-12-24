/**
 * The name an applying node files an item of its list under, a card's or a proposal's: the run, the node and the item, the same on every
 * pass, so a pass run again finds what the one before it filed. Pure.
 */
import { CARD_NAME_MOST } from 'objects';
import { versionDigest } from '../digest/digest.ts';

/**
 * `<run>-<node>-<item>`, or, where that is longer than a name may be (`CARD_NAME_MOST`), its start and the digest of the whole, so two
 * items whose names start alike still have a name each.
 * @param run The run's id.
 * @param node The applying node.
 * @param item The item's name in the list.
 */
export const filedNameOf = (run: string, node: string, item: string) => {
  const whole = `${run}-${node}-${item}`;
  if (whole.length <= CARD_NAME_MOST) return whole;
  const digest = versionDigest(whole);
  return `${whole.slice(0, CARD_NAME_MOST - digest.length - 1)}-${digest}`;
};
