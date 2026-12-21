/**
 * What each factory takes from a catalog's repository, read for the Catalog's `factories`: the folders it pinned from there, and the
 * blocks its tree holds (`FactoryUses`), which `catalogUsersOf` weighs. Read once for a request.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { FactoryUses, UsedBlockKind } from '../../contracts/catalog-users.contract.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import { sameRepository } from './catalog/index.ts';

/** Where each kind of block is kept in a tree. */
const HOLDERS = [
  ['workflow', 'workflows'],
  ['agent', 'agents'],
  ['skill', 'skills'],
] as const satisfies readonly (readonly [UsedBlockKind, string])[];

/** The names of the folders in `dir`; none where it is not there. */
const foldersIn = (dir: string) =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? [e.name] : [])) : [];

/**
 * Each factory of the store that reads, as the count of a catalog of the repository `repository` reads it: the folder of each package
 * it pinned from that repository (its template's and each add-on's), and the blocks its tree holds by kind and folder name.
 * @param home The store's root.
 * @param repository The catalog's repository, as the catalog reads it.
 */
export const factoryUsesOf = Effect.fn('factoryUsesOf')(function* (home: string, repository: string) {
  const listing = yield* listedAt(home);
  return [...listing]
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((f) => {
      if ('error' in f) return [];
      const pins = [f.template?.from, ...(f.template?.addOns ?? []).map((one) => one.from)];
      const pinned = pins.flatMap((from) =>
        from !== undefined && sameRepository(from.repository) === sameRepository(repository) ? [from.path] : [],
      );
      const tree = f.tree;
      const holds =
        pinned.length && tree !== undefined
          ? HOLDERS.flatMap(([kind, folder]) => foldersIn(path.join(tree, folder)).map((name) => ({ kind, name })))
          : [];
      return [{ name: f.name, pinned, holds } satisfies FactoryUses];
    });
});
