/**
 * The catalogs' two pages are two pages: a catalog's own page, `/catalogs/$catalog`, hangs from the root and not from the list at
 * `/catalogs`, which draws no outlet, so the address of a catalog opens the catalog and never the list again (the route file is
 * `catalogs_.$catalog.tsx`, the trailing `_` that the agents' and workflows' pages use).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TREE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'routeTree.gen.ts'), 'utf8');

/** The route of the tree with this `id`: its path and the parent it hangs from, as the generated tree writes them. */
function routeOf(id: string) {
  const block = TREE.split('\n\n')
    .join('\n')
    .split('.update({')
    .find((part) => part.startsWith(`\n  id: '${id}',`));
  assert.ok(block, `the tree holds the route ${id}`);
  return {
    path: /path: '([^']*)'/.exec(block)?.[1],
    parent: /getParentRoute: \(\) => (\w+)/.exec(block)?.[1],
  };
}

test("a catalog's page hangs from the root, whose address /catalogs/$catalog the list does not answer", () => {
  assert.deepEqual(routeOf('/catalogs_/$catalog'), { path: '/catalogs/$catalog', parent: 'rootRouteImport' });
  assert.deepEqual(routeOf('/catalogs'), { path: '/catalogs', parent: 'rootRouteImport' });
});
