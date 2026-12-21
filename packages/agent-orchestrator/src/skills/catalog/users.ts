/**
 * Which factories use an item of a catalog of Nemia packages (`catalogUsersOf`). Pure.
 */
import type { CatalogUsersOf, FactoryUses, UsedItem } from '../../../contracts/catalog-users.contract.ts';

/** Whether `f` took the item itself: a package it pins is at the item's folder. */
const tookIt = (item: UsedItem, f: FactoryUses) => item.path !== null && f.pinned.includes(item.path);

/** Whether `f` holds the block `item` names, brought by a package it took from the same repository. */
const broughtIt = (item: UsedItem, f: FactoryUses) =>
  item.path !== null &&
  (item.kind === 'workflow' || item.kind === 'agent' || item.kind === 'skill') &&
  f.pinned.length > 0 &&
  f.holds.some((h) => h.kind === item.kind && h.name === item.name);

/**
 * The names of the factories that use the item, in the order given: one that pinned its folder, and, for a block, one that took any
 * package from the repository and holds a block of that kind and name.
 * @param item The item asked of: its kind, name and folder.
 * @param factories Each factory's pins from the catalog's repository and the blocks its tree holds, by name.
 */
export const catalogUsersOf: CatalogUsersOf = (item, factories) =>
  factories.filter((f) => tookIt(item, f) || broughtIt(item, f)).map((f) => f.name);
