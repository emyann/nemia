/**
 * A package taken from a catalog, pinned to the commit the catalog read (`catalogPackage`), and the folder it is read from at that commit
 * (`fetchedPackage`): the store keeps each commit of a repository it fetched for a package under `sources/`, so a factory reads its
 * pinned files again with no network, and fetches the commit again, by its name, where the folder is gone. What pins a package is its
 * repository, its folder there and the commit: the catalog's name is how a person typed it, so a catalog renamed or removed changes
 * nothing a factory reads.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Effect, Option } from 'effect';
import type { CatalogItemKind } from 'objects';
import { Invalid, NotFound } from '../../refusal/refusal.ts';
import { PlaceService } from '../../place/place.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { heldCatalog } from '../../skills/catalog.verb.ts';
import { sameRepository } from '../../skills/catalog/catalog.ts';
import { snapshotted } from '../../skills/snapshot.store.ts';
import type { PackageFrom } from '../factory.ts';
import { catalogNamed } from '../../template/door/templates.ts';

/**
 * The package `given` names in a catalog, of the kind `kind`, pinned to the commit the catalog read: its repository, its folder there and
 * the commit; undefined where `given` is no `<name>@<catalog>`. Refused `NotFound` where the store holds no such catalog, or the
 * catalog lists no such package, naming those it lists.
 * @param given The source as the person typed it.
 * @param kind The kind of package asked for.
 */
export const catalogPackage = Effect.fn('catalogPackage')(function* (given: string, kind: Extract<CatalogItemKind, 'template' | 'add-on'>) {
  const named = catalogNamed(given);
  if (named === undefined) return undefined;
  const { name, catalog } = named;
  const record = yield* heldCatalog(catalog);
  const item = record.read.items.find((one) => one.kind === kind && one.name === name);
  if (item === undefined || item.path === null) {
    const listed = record.read.items.filter((one) => one.kind === kind).map((one) => one.name);
    return yield* Effect.fail(
      new NotFound({
        message: `the catalog ${catalog} lists no ${kind} named ${name} at ${record.read.commit.slice(0, 7)}: ${listed.length ? `its ${kind}s are ${listed.join(', ')}` : `it lists no ${kind}`}. Read it again with nemia catalogs update ${catalog} if it was added since.`,
        details: { kind: 'Catalog', name: catalog },
      }),
    );
  }
  return { repository: record.read.url, path: item.path, commit: record.read.commit } satisfies PackageFrom;
});

/** The folder of the store a repository's fetched commits are kept under, by a digest of its URL. */
const sourcesOf = (root: string, repository: string) =>
  path.join(root, 'sources', createHash('sha256').update(sameRepository(repository)).digest('hex').slice(0, 16));

/**
 * The folder the package `from` is read from: its folder in the commit the store keeps for its repository, the commit fetched first,
 * by its name, where the store keeps none. Refused as the git place refuses a fetch.
 * @param from The package's repository, its folder there and the commit it is pinned to.
 */
export const fetchedPackage = Effect.fn('fetchedPackage')(function* (from: PackageFrom) {
  const tree = path.join(sourcesOf(yield* StoreRoot, from.repository), from.commit);
  if (!fs.lstatSync(tree, { throwIfNoEntry: false })?.isDirectory()) {
    const place = yield* Effect.serviceOption(PlaceService);
    if (Option.isNone(place))
      return yield* Effect.fail(
        new Invalid({
          message: `${from.repository} at ${from.commit.slice(0, 7)} is not kept on this machine, and this program reaches no git place to fetch it: run it from the daemon, which fetches it.`,
          details: { kind: 'Catalog', causes: [{ reason: 'FieldValueInvalid', field: 'source' }] },
        }),
      );
    yield* Effect.provideService(snapshotted(from.repository, from.commit, tree, { kind: 'Catalog' }), PlaceService, place.value);
  }
  return path.join(tree, from.path);
});
