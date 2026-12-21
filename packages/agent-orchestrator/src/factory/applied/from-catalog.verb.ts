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
import { sameRepository } from '../../skills/catalog/index.ts';
import { snapshotted } from '../../skills/snapshot.store.ts';
import type { FactoryAddOn, PackageFrom } from '../factory.ts';
import type { AddOnMove } from './packages.ts';
import { CatalogDoor } from '../../skills/catalog.store.ts';
import { catalogNamed, type BlockKind } from '../../template/door/templates.ts';
import { withValuesAt } from '../../frontmatter/frontmatter.ts';

/**
 * The package `given` names in a catalog, of the kind `asked`, or the block it names (`<kind>/<name>@<catalog>`), pinned to the commit
 * the catalog read: its repository, its folder there and the commit; undefined where `given` names nothing in a catalog. Refused
 * `NotFound` where the store holds no such catalog, or the catalog lists no such package or block, naming those it lists.
 * @param given The source as the person typed it.
 * @param asked The kind of package asked for, where `given` names no block.
 */
export const catalogPackage = Effect.fn('catalogPackage')(function* (
  given: string,
  asked: Extract<CatalogItemKind, 'template' | 'add-on'>,
) {
  const named = catalogNamed(given);
  if (named === undefined) return undefined;
  const { name, catalog } = named;
  const kind: CatalogItemKind = named.block ?? asked;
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
 * The commit the store keeps for the repository of `from`, fetched first, by its name, where the store keeps none. Refused as the git place
 * refuses a fetch.
 * @param from The package's repository, its folder there and the commit it is pinned to.
 */
const fetchedTree = Effect.fn('fetchedTree')(function* (from: PackageFrom) {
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
  return tree;
});

/**
 * The folder the package `from` is read from: its folder in the commit the store keeps for its repository, the commit fetched first,
 * by its name, where the store keeps none. Refused as the git place refuses a fetch, and `Invalid` where the program reaches no place.
 * @param from The package's repository, its folder there and the commit it is pinned to.
 */
export const fetchedPackage = Effect.fn('fetchedPackage')(function* (from: PackageFrom) {
  return path.join(yield* fetchedTree(from), from.path);
});

/** Where each kind of block is kept, in a repository and in a package. */
const HOLDERS = { workflow: 'workflows', agent: 'agents', skill: 'skills' } as const satisfies Record<BlockKind, string>;

/**
 * The name a block taken alone is attached under, as an add-on is: its kind and its name, `agent-writer`.
 * @param block The block's kind.
 * @param name The block's name.
 */
export const blockAddOnName = (block: BlockKind, name: string) => `${block}-${name}`;

/**
 * The folder a block taken alone from a catalog is read from, as an add-on of that one block (`blockAddOnName`): a `nemia.yaml` that
 * lists it and the block's files, written once beside the commit the store keeps (`fetchedPackage`), so the factory assembles it as any
 * add-on, and a block an add-on lists too is kept once. Its version is `0.0.0`: the commit is what pins it.
 * @param from The block's repository, its folder there and the commit it is pinned to.
 * @param block The block's kind.
 */
export const fetchedBlock = Effect.fn('fetchedBlock')(function* (from: PackageFrom, block: BlockKind) {
  const tree = yield* fetchedTree(from);
  const files = path.join(tree, from.path);
  const name = path.posix.basename(from.path);
  const own = blockAddOnName(block, name);
  const folder = path.join(`${tree}.blocks`, own);
  if (!fs.lstatSync(path.join(folder, 'nemia.yaml'), { throwIfNoEntry: false })?.isFile()) {
    const staging = `${folder}.write-${process.pid}`;
    fs.rmSync(staging, { recursive: true, force: true });
    fs.cpSync(files, path.join(staging, HOLDERS[block], name), { recursive: true });
    const manifest = withValuesAt('', [
      [['apiVersion'], 'nemia.dev/v1alpha1'],
      [['kind'], 'AddOn'],
      [['metadata', 'name'], own],
      [['metadata', 'description'], `The ${block} ${name}, taken alone from ${from.repository}.`],
      [['spec', 'version'], '0.0.0'],
      [['spec', 'blocks', HOLDERS[block]], [name]],
    ]);
    fs.writeFileSync(path.join(staging, 'nemia.yaml'), manifest);
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(folder), { recursive: true });
    fs.renameSync(staging, folder);
  }
  return folder;
});

/**
 * `moves` with the trust label the person gave the catalog each add-on attached or moved was taken from, by `addOns`, the add-ons wanted;
 * one of Nemia or of a folder, or of a catalog since removed, carries none.
 * @param moves How the add-ons change.
 * @param addOns The add-ons wanted, by whose source a move is found.
 */
export const trustedMoves = Effect.fn('trustedMoves')(function* (moves: readonly AddOnMove[], addOns: readonly FactoryAddOn[]) {
  const door = (yield* CatalogDoor).catalogs;
  return yield* Effect.forEach(moves, (move) =>
    Effect.gen(function* () {
      const catalog = catalogNamed(addOns.find((one) => one.name === move.name)?.source ?? '')?.catalog;
      if (move.to === undefined || catalog === undefined) return move;
      const record = yield* door.read(catalog);
      return record === undefined ? move : { ...move, trust: record.spec.trust };
    }),
  );
});
