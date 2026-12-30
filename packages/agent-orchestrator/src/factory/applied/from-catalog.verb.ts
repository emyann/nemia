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
import { Invalid, isRefusal, NotFound } from '../../refusal/refusal.ts';
import { PlaceService } from '../../place/place.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { heldCatalog } from '../../skills/catalog.verb.ts';
import { sameRepository } from '../../skills/catalog/index.ts';
import { snapshotted } from '../../skills/snapshot.store.ts';
import type { FactoryAddOn, PackageFrom, TemplateAt } from '../factory.ts';
import type { AddOnMove } from './packages.ts';
import { CatalogDoor } from '../../skills/catalog.store.ts';
import { templatePlace } from '../../template/door/templates.store.ts';
import { catalogNamed, sourceGiven, type BlockKind } from '../../template/door/templates.ts';
import { fetchFixes, newNameFixes, type RefusedCall, templateFixes, unheldFixes, unlistedFixes } from '../../fixes/index.ts';
import { successorAmong } from './successor.verb.ts';
import { withValuesAt } from '../../frontmatter/frontmatter.ts';

/** The name of the add-on that `read`, a catalog as last read, lists and that declares it was `name`; undefined where none does. */
const renamedInCatalog = Effect.fn('renamedInCatalog')(function* (
  name: string,
  read: { readonly url: string; readonly commit: string; readonly items: readonly { kind: string; path: string | null }[] },
) {
  const places: string[] = [];
  for (const item of read.items) {
    if (item.kind !== 'add-on' || item.path === null) continue;
    const from = { repository: read.url, path: item.path, commit: read.commit } satisfies PackageFrom;
    const place = yield* fetchedPackage(from).pipe(Effect.catchIf(isRefusal, () => Effect.succeed(undefined)));
    if (place !== undefined) places.push(place);
  }
  return (yield* successorAmong({ name, major: 0 }, places))?.name;
});

/**
 * The package `given` names in a catalog, of the kind `asked`, or the block it names (`<kind>/<name>@<catalog>`), pinned to the commit
 * the catalog read: its repository, its folder there and the commit; undefined where `given` names nothing in a catalog. Refused
 * `NotFound` where the store holds no such catalog, or the catalog lists no such package or block, naming those it lists, or
 * what an add-on it lists says the one named is called now.
 * @param given The source as the person typed it.
 * @param asked The kind of package asked for, where `given` names no block.
 * @param call The call that names it, which the refusal's way out makes again; undefined for a read.
 */
export const catalogPackage = Effect.fn('catalogPackage')(function* (
  given: string,
  asked: Extract<CatalogItemKind, 'template' | 'add-on'>,
  call: RefusedCall | undefined,
) {
  const named = catalogNamed(given);
  if (named === undefined) return undefined;
  const { name, catalog } = named;
  const kind: CatalogItemKind = named.block ?? asked;
  const record = yield* heldCatalog(catalog);
  const item = record.read.items.find((one) => one.kind === kind && one.name === name);
  if (item === undefined || item.path === null) {
    const listed = record.read.items.filter((one) => one.kind === kind).map((one) => one.name);
    const now = kind === 'add-on' && call !== undefined ? yield* renamedInCatalog(name, record.read) : undefined;
    if (now !== undefined && call !== undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `the catalog ${catalog} lists no ${kind} named ${name} at ${record.read.commit.slice(0, 7)}: it is called ${now} now.`,
          details: { kind: 'Catalog', name: catalog, remedies: newNameFixes(call, given, `${now}@${catalog}`) },
        }),
      );
    return yield* Effect.fail(
      new NotFound({
        message: `the catalog ${catalog} lists no ${kind} named ${name} at ${record.read.commit.slice(0, 7)}: ${listed.length ? `its ${kind}s are ${listed.join(', ')}` : `it lists no ${kind}`}.`,
        details: { kind: 'Catalog', name: catalog, remedies: unlistedFixes(call, catalog) },
      }),
    );
  }
  return { repository: record.read.url, path: item.path, commit: record.read.commit } satisfies PackageFrom;
});

/**
 * The package named `source` (`<name>@<catalog>`), pinned to the commit of the held catalog that is of the repository `from` names and
 * lists a template of that name: how an upgrade follows the repository a template was pinned to, whatever its catalog is now called.
 * Refused `NotFound` where no held catalog is of that repository or lists it, naming the catalog to add.
 * @param source The template's source as the factory records it.
 * @param from The pin the factory holds now.
 * @param call The upgrade that follows it, which the refusal's ways out make again.
 */
export const catalogFollowing = Effect.fn('catalogFollowing')(function* (source: string, from: PackageFrom, call: RefusedCall) {
  const name = catalogNamed(source)?.name ?? '';
  const records = yield* (yield* CatalogDoor).catalogs.list();
  const held = records.filter((record) => sameRepository(record.read.url) === sameRepository(from.repository));
  const found = held.flatMap((record) => {
    const item = record.read.items.find((one) => one.kind === 'template' && one.name === name);
    return item === undefined || item.path === null ? [] : [{ repository: record.read.url, path: item.path, commit: record.read.commit }];
  });
  const [first] = found;
  if (first === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `no catalog held lists the template ${name} of ${from.repository}.`,
        details: {
          kind: 'Catalog',
          name,
          remedies: unheldFixes(
            call,
            from.repository,
            held.map((record) => record.name),
          ),
        },
      }),
    );
  return first satisfies PackageFrom;
});

/**
 * The trust label the person gave the held catalog of the repository `from` names, the first held if several; null where none is held, the
 * catalog since removed.
 * @param from The package's pin.
 */
export const catalogTrust = Effect.fn('catalogTrust')(function* (from: PackageFrom) {
  const records = yield* (yield* CatalogDoor).catalogs.list();
  return records.find((record) => sameRepository(record.read.url) === sameRepository(from.repository))?.spec.trust ?? null;
});

/**
 * The folder the template `at` is read from: its folder in the commit the store keeps where it is pinned (`fetchedPackage`), else the
 * place its source names (`templatePlace`).
 * @param at The template's source and, taken from a catalog, its pin.
 */
export const templateRead = Effect.fn('templateRead')(function* (at: TemplateAt) {
  return at.from === undefined ? yield* templatePlace(at.source) : yield* fetchedPackage(at.from);
});

/** The folder of the store a repository's fetched commits are kept under, by a digest of its URL. */
const sourcesOf = (root: string, repository: string) =>
  path.join(root, 'sources', createHash('sha256').update(sameRepository(repository)).digest('hex').slice(0, 16));

/**
 * The commit the store keeps for the repository of `from`, fetched first, by its name, where the store keeps none. A fetch refused because
 * another reader put the commit there first is no refusal: the place moves a tree there whole. Refused as the git place refuses a fetch.
 * @param from The package's repository, its folder there and the commit it is pinned to.
 */
const fetchedTree = Effect.fn('fetchedTree')(function* (from: PackageFrom) {
  const tree = path.join(sourcesOf(yield* StoreRoot, from.repository), from.commit);
  const kept = () => fs.lstatSync(tree, { throwIfNoEntry: false })?.isDirectory() === true;
  if (!kept()) {
    const place = yield* Effect.serviceOption(PlaceService);
    if (Option.isNone(place))
      return yield* Effect.fail(
        new Invalid({
          message: `${from.repository} at ${from.commit.slice(0, 7)} is not kept on this machine, and this program reaches no git place to fetch it.`,
          details: { kind: 'Catalog', causes: [{ reason: 'FieldValueInvalid', field: 'source' }], remedies: fetchFixes() },
        }),
      );
    yield* snapshotted(from.repository, from.commit, tree, { kind: 'Catalog' }).pipe(
      Effect.catchIf(kept, () => Effect.void),
      Effect.provideService(PlaceService, place.value),
    );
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
 * @param as The name the block's folder takes in the factory, where it is not its own; the add-on's name stays `<kind>-<name>`.
 */
export const fetchedBlock = Effect.fn('fetchedBlock')(function* (from: PackageFrom, block: BlockKind, as?: string) {
  const tree = yield* fetchedTree(from);
  const files = path.join(tree, from.path);
  const name = path.posix.basename(from.path);
  const own = blockAddOnName(block, name);
  const held = as ?? name;
  const folder = path.join(`${tree}.blocks`, as === undefined ? own : path.join(`as-${as}`, own));
  if (!fs.lstatSync(path.join(folder, 'nemia.yaml'), { throwIfNoEntry: false })?.isFile()) {
    const staging = `${folder}.write-${process.pid}`;
    fs.rmSync(staging, { recursive: true, force: true });
    fs.cpSync(files, path.join(staging, HOLDERS[block], held), { recursive: true });
    const manifest = withValuesAt('', [
      [['apiVersion'], 'nemia.dev/v1alpha1'],
      [['kind'], 'AddOn'],
      [['metadata', 'name'], own],
      [['metadata', 'description'], `The ${block} ${name}, taken alone from ${from.repository}.`],
      [['spec', 'version'], '0.0.0'],
      [['spec', 'blocks', HOLDERS[block]], [held]],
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

/**
 * The template `given`, as the factory records it: a catalog's `<name>@<catalog>` kept as typed and pinned to the commit its catalog read,
 * else the builtin's name or the folder's whole path. Refused `Invalid` for a block, which is no template, and as `catalogPackage` refuses.
 * @param given The `--template` word as typed.
 * @param name The factory's name, said in a refusal.
 * @param notDone What a refusal says was not done.
 * @param call The call that names it, which a refusal's way out makes again.
 */
export const templateTaken = Effect.fn('templateTaken')(function* (given: string, name: string, notDone: string, call: RefusedCall) {
  if (catalogNamed(given)?.block !== undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `${given} is a ${catalogNamed(given)?.block} a catalog lists, not a template. ${notDone}`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'template' }], remedies: templateFixes(call) },
      }),
    );
  const from = yield* catalogPackage(given, 'template', call);
  return {
    source: from === undefined ? sourceGiven(given) : given,
    ...(from === undefined ? {} : { from }),
  } satisfies TemplateAt;
});
