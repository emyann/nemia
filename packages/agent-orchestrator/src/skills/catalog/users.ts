/**
 * Which factories use an item of a catalog of Nemia packages (`catalogUsersOf`). Pure.
 */
import type { CatalogUsersOf } from '../../../contracts/catalog-users.contract.ts';

/**
 * The names of the factories that use the item, in order: one that pinned its folder, and, for a block, one that took any package from
 * the repository and holds a block of that kind and name.
 * @param item The item asked of: its kind, name and folder.
 * @param factories Each factory's pins from the catalog's repository and the blocks its tree holds.
 */
export const catalogUsersOf: CatalogUsersOf = (item, factories) => {
  if (item.path === null) return [];
  const block = item.kind === 'workflow' || item.kind === 'agent' || item.kind === 'skill';
  return factories
    .filter(
      (f) =>
        f.pinned.includes(item.path ?? '') ||
        (block && f.pinned.length > 0 && f.holds.some((h) => h.kind === item.kind && h.name === item.name)),
    )
    .map((f) => f.name)
    .sort();
};
