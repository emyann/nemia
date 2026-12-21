/**
 * What a person's choices at a gate do to the changes a step proposed, proved by `contracts/change-choice.contract.ts`: the applying node
 * applies the items the person did not decline and records the others declined; `nemia approve` refuses a decline that names no item
 * listed behind the gate before it writes anything. Pure.
 */
import type { ChangeDecline, ChangesChosen, DeclineRefused } from '../../contracts/change-choice.contract.ts';

/**
 * Whether the node applies or declines each item of its list, in the list's order.
 * @param names The item names of the node's list, in order.
 * @param declined The names the approval declined for this node.
 */
export const changesChosen: ChangesChosen = (names, declined) => names.map((n) => (declined.includes(n) ? 'decline' : 'apply'));

/**
 * The first decline that names no item listed behind the gate, or null where each names one.
 * @param items Every item listed behind the gate, each by its node and name.
 * @param declines The declines an approval carries.
 */
export const declineRefused: DeclineRefused = (items, declines) => {
  for (const d of declines) if (!items.some((i) => i.node === d.node && i.name === d.name)) return d;
  return null;
};

export type { ChangeDecline };
