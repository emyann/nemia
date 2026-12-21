import assert from 'node:assert';
import { test } from 'vitest';
import { holds } from '@emyann/tsverify';
import { CATALOG_ITEM_KINDS, type CatalogItemKind } from 'objects';
import { catalogCountsTestedSpec } from '../contracts/catalog-counts.contract.ts';
import { catalogCounts } from '../src/lib/catalogCounts.ts';

/** Every list of up to `length` kinds. */
const lists = (length: number) => {
  let all: CatalogItemKind[][] = [[]];
  for (let at = 0; at < length; at++) all = [[], ...all.flatMap((rest) => CATALOG_ITEM_KINDS.map((kind) => [kind, ...rest]))];
  return all;
};

test('catalogCounts counts exactly the items of each kind, over every list of up to five kinds', () => {
  const law = holds(catalogCountsTestedSpec.ensures.countIsExact);
  for (const kinds of lists(5)) assert.ok(law({ input: [kinds], output: catalogCounts(kinds) } as never), kinds.join());
});
