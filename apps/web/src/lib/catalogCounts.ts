/**
 * How many items of each kind a catalog holds, in the order the card reads them (`catalogCounts`); proved by
 * `contracts/catalog-counts.contract.ts`. Pure.
 */
import { CATALOG_ITEM_KINDS, type CatalogItemKind } from 'objects';
import type { CatalogCounts } from '../../contracts/catalog-counts.contract.ts';

/**
 * One row a kind the catalog holds, in `CATALOG_ITEM_KINDS` order, and none for a kind it holds none of.
 * @public tsverify proves it through this export.
 * @param kinds The kind of each item the catalog lists.
 */
export const catalogCounts: CatalogCounts = (kinds: readonly CatalogItemKind[]) =>
  CATALOG_ITEM_KINDS.map((kind) => ({ kind, count: kinds.filter((one) => one === kind).length })).filter((row) => row.count > 0);
