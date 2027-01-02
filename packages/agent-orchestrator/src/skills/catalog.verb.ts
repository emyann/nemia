/**
 * The catalogs as entries of the command table and the programs the api calls: `CATALOGS_ADD` fetches a repository's commit through the git
 * place (`snapshot`), reads it as a plugin marketplace, a repository of packages or a skill repository (`catalogOf`) and keeps its items;
 * `CATALOGS_UPDATE` reads it again at the tip of its ref; `CATALOGS_TRUST` writes the person's trust label. A list or a read answers the
 * record alone, never the network. A factory upgrade that takes code to run from an unreviewed catalog is filed by a person alone, who
 * holds `unvouched-code` (`person-files.ts`), so a label that vouches for a catalog anew asks for that role too, for the whole store.
 * Whether the person may write at all is the api's to say, as for `skills add`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Result, Schema } from 'effect';
import { PLUGIN_MARKETPLACE_FILE } from 'agent-runtime/vocabulary';
import {
  API_VERSION,
  CATALOG_TRUSTS,
  CATALOGS_ADD_WORDS,
  CATALOGS_TRUST_WORDS,
  CATALOGS_UPDATE_WORDS,
  type Catalog,
  type CatalogTrust,
  DRY_RUN_ALL,
} from 'objects';
import { AlreadyExists, Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import type { Served } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { agentNameRefusal } from '../agents/agents.ts';
import { installedPlugins, installedSkills } from '../library/library.store.ts';
import type { FactoryUses } from '../../contracts/catalog-users.contract.ts';
import { factoryUsesOf } from './catalog-users.store.ts';
import { catalogUsersOf } from './catalog/users.ts';
import { atRevisions, type AtRevisions } from '../object/listed.verb.ts';
import { catalogOf, sameRepository } from './catalog/catalog.ts';
import { CatalogDoor, type CatalogRecord } from './catalog.store.ts';
import { keyOf, skillFoldersIn } from './install.store.ts';
import type { CatalogPackage, CatalogRead, MarketplaceEntry, MarketplaceRead } from '../../contracts/skill-catalog.contract.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { inWork, snapshotted, sourceTypeOf } from './snapshot.store.ts';
import { sourceRead } from './install/install.ts';
import { vouchAskedOf } from '../factory/upgrade/person-files.ts';
import { keptJudged } from '../role/kept.verb.ts';

/** Where a plugin marketplace keeps its file in the repository. */
const MARKETPLACE_FILE = path.join(...PLUGIN_MARKETPLACE_FILE);

/** A value that is a record. */
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The non-empty string `value` is, or null. */
const textOf = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : null);

/** A plugin's `source` said as words: a path as written, a GitHub repo by its `repo`, a URL by `url` and `path`, any other kind by name. */
function sourceWords(source: unknown) {
  if (typeof source === 'string') return textOf(source);
  if (!isRecord(source)) return null;
  const kind = textOf(source.source);
  if (kind === 'github') return textOf(source.repo) ?? kind;
  if (kind === 'url' || kind === 'git-subdir') {
    const url = textOf(source.url);
    const at = textOf(source.path);
    return url === null ? kind : at === null ? url : `${url} ${at}`;
  }
  return kind;
}

/** The marketplace file `text` holds, as the contract reads it: lenient on what a marketplace allows, refusing what it does not read. */
function marketplaceOf(text: string) {
  const parsed = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(text);
  if (Result.isFailure(parsed)) return { kind: 'unread', message: 'it is not JSON' } satisfies MarketplaceRead;
  const json = parsed.success;
  if (!isRecord(json) || !Array.isArray(json.plugins))
    return { kind: 'unread', message: 'it has no plugins array' } satisfies MarketplaceRead;
  const plugins = json.plugins.map(
    (plugin: unknown) =>
      ({
        name: isRecord(plugin) ? textOf(plugin.name) : null,
        description: isRecord(plugin) ? textOf(plugin.description) : null,
        source: isRecord(plugin) ? sourceWords(plugin.source) : null,
      }) satisfies MarketplaceEntry,
  );
  return { kind: 'read', name: textOf(json.name), plugins } satisfies MarketplaceRead;
}

/** How deep a fetched tree is walked for a package's `nemia.yaml`. */
const PACKAGES_DEEPEST = 6;

/** The folders a walk of a fetched tree never enters. */
const UNWALKED = new Set(['.git', 'node_modules']);

/** The YAML file at `file` as its values, or undefined where it is not there or does not read. */
function yamlAt(file: string) {
  try {
    return fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ? frontmatterValues(fs.readFileSync(file, 'utf8')) : undefined;
  } catch {
    return undefined;
  }
}

/** The non-empty string at `key` of the map `value`, or null. */
const keyText = (value: unknown, key: string) => (isRecord(value) ? textOf(value[key]) : null);

/** The kind of package a `nemia.yaml` says it is, or null for one that is neither a template nor an add-on. */
const packageKindOf = (manifest: unknown) =>
  isRecord(manifest) ? (manifest.kind === 'FactoryTemplate' ? 'template' : manifest.kind === 'AddOn' ? 'add-on' : null) : null;

/** The file each kind of block holds in its folder, which makes the folder one, and its description's reader. */
const BLOCK_FILES = [
  { holder: 'workflows', kind: 'workflow', file: 'WORKFLOW.md', described: (at: string) => keyOf(at, 'description') },
  { holder: 'agents', kind: 'agent', file: 'agent.yaml', described: (at: string) => keyText(yamlAt(at), 'description') },
  { holder: 'skills', kind: 'skill', file: 'SKILL.md', described: (at: string) => keyOf(at, 'description') },
] as const;

/** The path of `name` under `rel`, from the tree's root. */
const under = (rel: string, name: string) => (rel === '' ? name : `${rel}/${name}`);

/**
 * The blocks kept in the folder `holder` of the fetched repository `tree`, beside an `add-ons/` folder: each folder of its `workflows/`,
 * `agents/` and `skills/` that holds its kind's file, by kind then name.
 */
function blocksBeside(tree: string, holder: string) {
  return BLOCK_FILES.flatMap(({ holder: folder, kind, file, described }) => {
    const dir = path.join(tree, holder, folder);
    if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return [];
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && fs.lstatSync(path.join(dir, entry.name, file), { throwIfNoEntry: false })?.isFile())
      .map((entry) => entry.name)
      .sort()
      .map(
        (name) =>
          ({
            kind,
            path: under(under(holder, folder), name),
            name,
            description: described(path.join(dir, name, file)),
          }) satisfies CatalogPackage,
      );
  });
}

/**
 * The packages of the fetched repository `tree` (each folder whose `nemia.yaml` is a template or an add-on, by path; a package's own
 * folders are not walked for another), then the blocks kept beside each `add-ons/` folder those packages sit in.
 * @param tree The folder the repository's commit was written into.
 */
function packagesIn(tree: string) {
  const found: CatalogPackage[] = [];
  const walk = (rel: string, depth: number) => {
    const manifest = yamlAt(path.join(tree, rel, 'nemia.yaml'));
    const kind = packageKindOf(manifest);
    if (kind !== null) {
      const meta = isRecord(manifest) ? manifest.metadata : undefined;
      found.push({
        kind,
        path: rel,
        name: keyText(meta, 'name') ?? path.basename(path.join(tree, rel)),
        description: keyText(meta, 'description'),
      });
      return;
    }
    if (depth >= PACKAGES_DEEPEST) return;
    for (const entry of fs
      .readdirSync(path.join(tree, rel), { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)))
      if (entry.isDirectory() && !UNWALKED.has(entry.name)) walk(under(rel, entry.name), depth + 1);
  };
  walk('', 0);
  const holders = new Set(
    found
      .filter((p) => p.kind === 'add-on' && path.posix.basename(path.posix.dirname(p.path)) === 'add-ons')
      .map((p) => path.posix.dirname(path.posix.dirname(p.path))),
  );
  return [...found, ...[...holders].sort().flatMap((holder) => blocksBeside(tree, holder === '.' ? '' : holder))];
}

/**
 * What the fetched repository `tree` holds of a catalog: its marketplace file, read; its packages and the blocks beside them; and each
 * folder holding a SKILL.md with its description.
 * @param tree The folder the repository's commit was written into.
 * @param url The repository's URL, as the source read.
 * @param asked The name the person asked for, null where none.
 */
function catalogReadIn(tree: string, url: string, asked: string | null) {
  const file = path.join(tree, MARKETPLACE_FILE);
  const marketplace = fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ? marketplaceOf(fs.readFileSync(file, 'utf8')) : null;
  const packages = marketplace === null ? packagesIn(tree) : [];
  const skills =
    marketplace === null && packages.length === 0
      ? skillFoldersIn(tree).map((folder) => ({
          path: folder.path,
          name: folder.name,
          description: keyOf(path.join(tree, folder.path, 'SKILL.md'), 'description'),
        }))
      : [];
  return { asked, url, marketplace, packages, skills } satisfies CatalogRead;
}

/** What `catalogs add`'s handler takes: the source as typed, and the ref, the name and the trust label where the person gave them. */
const CatalogAddInput = Schema.Struct({
  source: Schema.String,
  ref: Schema.optionalKey(Schema.String),
  name: Schema.optionalKey(Schema.String),
  trust: Schema.optionalKey(Schema.Literals(CATALOG_TRUSTS)),
});
type CatalogAddInput = typeof CatalogAddInput.Type;

/** What `catalogs update`'s handler takes: the catalog's name. */
const CatalogUpdateInput = Schema.Struct({ name: Schema.String });
type CatalogUpdateInput = typeof CatalogUpdateInput.Type;

/**
 * What `catalogs trust`'s handler takes: the catalog's name and its new label, and, where the write is a spec read before, its source, its
 * ref and the resourceVersion it read, which must be the ones held; `dryRun`, that every check runs and nothing is written.
 */
const CatalogTrustInput = Schema.Struct({
  name: Schema.String,
  trust: Schema.Literals(CATALOG_TRUSTS),
  source: Schema.optionalKey(Schema.String),
  ref: Schema.optionalKey(Schema.String),
  resourceVersion: Schema.optionalKey(Schema.String),
  dryRun: Schema.optionalKey(Schema.Literal(DRY_RUN_ALL)),
});
type CatalogTrustInput = typeof CatalogTrustInput.Type;

/** The paths of the SKILL.md files the lock pins from the repository `url`. */
const pinnedFrom = (home: string, url: string) =>
  new Set(
    Object.values(installedSkills(home))
      .filter((pin) => sameRepository(pin.sourceUrl) === sameRepository(url))
      .map((pin) => pin.skillPath),
  );

/** What each factory takes from the repository of \`record\`, read for a catalog of packages alone. */
const usesOf = (home: string, record: CatalogRecord) =>
  record.read.shape === 'packages' ? factoryUsesOf(home, record.read.url) : Effect.succeed<FactoryUses[]>([]);

/** The object a record serves: its items marked installed where the lock pins their SKILL.md from its repository. */
const objectOf = (record: CatalogRecord, at: AtRevisions, home: string, uses: readonly FactoryUses[]) => {
  const pinned = pinnedFrom(home, record.read.url);
  const plugins = installedPlugins(home);
  return {
    apiVersion: API_VERSION,
    kind: 'Catalog',
    metadata: { name: record.name, creationTimestamp: record.since, resourceVersion: at.stamp(undefined, record.name) },
    spec: record.spec,
    status: {
      ...record.read,
      items: record.read.items.map((item) => ({
        ...item,
        ...(record.read.shape === 'packages'
          ? { factories: catalogUsersOf({ kind: item.kind, name: item.name, path: item.path }, uses) }
          : {}),
        installed:
          item.kind === 'plugin'
            ? plugins[`${item.name}@${record.name}`] !== undefined
            : item.kind === 'skill' && item.path !== null && pinned.has(item.path === '' ? 'SKILL.md' : `${item.path}/SKILL.md`),
      })),
    },
  } satisfies Catalog;
};

/**
 * The catalog `name`'s record, or `NotFound` naming how to add one.
 * @param name The catalog's name.
 */
export const heldCatalog = (name: string) =>
  Effect.gen(function* () {
    const record = yield* (yield* CatalogDoor).catalogs.read(name);
    if (record === undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `there is no catalog ${name}: add one with nemia catalogs add <source>, and list them with nemia get catalogs.`,
          details: { kind: 'Catalog', name },
        }),
      );
    return record;
  });

/** The object of the record `record`, stamped at the revisions read now. */
const served = (record: CatalogRecord) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    return objectOf(record, yield* atRevisions('Catalog', home), home, yield* usesOf(home, record));
  });

/**
 * The repository `source` names as a catalog, or `Invalid`: where it is no source, where it is a folder of a repository, or, as
 * `FieldValueNotSupported`, where it is a skill's page, whose skill the library takes and a catalog does not.
 */
const repositoryOf = (source: string) => {
  const read = sourceRead(source);
  if (read.kind === 'refused')
    return Effect.fail(
      new Invalid({ message: read.message, details: { kind: 'Catalog', causes: [{ reason: 'FieldValueInvalid', field: 'source' }] } }),
    );
  if (read.path !== null)
    return Effect.fail(
      new Invalid({
        message: `${source} is a folder of a repository, and a catalog is a whole repository: give the repository, ${read.url}, or add a skill of that folder to your library with nemia skills add ${source}.`,
        details: { kind: 'Catalog', causes: [{ reason: 'FieldValueInvalid', field: 'source' }] },
      }),
    );
  if (read.skill !== null)
    return Effect.fail(
      new Invalid({
        message: `${source} names one skill, and a catalog is a whole repository: add that skill to your library with nemia skills add ${source}, or give the repository, ${read.url}.`,
        details: { kind: 'Catalog', causes: [{ reason: 'FieldValueNotSupported', field: 'source' }] },
      }),
    );
  return Effect.succeed(read);
};

/**
 * The repository `url` at `ref` fetched and read as a catalog kept under `asked` (or its own name): what the record then holds of it.
 * Refused as `Invalid` where it has no shape, or where it names itself so that no object takes the name.
 */
const readOf = (url: string, ref: string | null, asked: string | null) =>
  Effect.gen(function* () {
    const root = yield* StoreRoot;
    return yield* inWork(root, (work) =>
      Effect.gen(function* () {
        const tree = path.join(work, 'tree');
        const fetched = yield* snapshotted(url, ref, tree, { kind: 'Catalog', ...(asked !== null && { name: asked }) });
        const found = catalogOf(catalogReadIn(tree, url, asked));
        if (found.kind === 'refused')
          return yield* Effect.fail(
            new Invalid({
              message: found.message,
              details: { kind: 'Catalog', causes: [{ reason: 'FieldValueInvalid', field: 'source' }] },
            }),
          );
        const bad = agentNameRefusal(found.name);
        if (bad !== undefined)
          return yield* Effect.fail(
            new Invalid({
              message: `${bad} The catalog is named ${found.name}: name it another with nemia catalogs add <source> --name <name>.`,
              details: { kind: 'Catalog', name: found.name },
            }),
          );
        return {
          name: found.name,
          read: {
            url,
            sourceType: sourceTypeOf(url),
            shape: found.kind,
            ref: fetched.ref,
            commit: fetched.commit,
            readAt: new Date().toISOString(),
            items: found.items.map(({ name, kind, description, path: at, source }) => ({ name, kind, description, path: at, source })),
          },
        };
      }),
    );
  });

/**
 * Refuses the label `next` where it vouches for a catalog nobody vouched for (`vouchAskedOf`) and the caller does not hold
 * `unvouched-code` for the whole store; asks nothing for any other label.
 * @param name The catalog's name, undefined for one added under its own.
 * @param was Its label now, null for one being added.
 * @param next The label asked.
 * @param notDone What a refusal says was not done.
 */
const vouchJudged = (name: string | undefined, was: CatalogTrust | null, next: CatalogTrust, notDone: string) =>
  vouchAskedOf(was, next)
    ? keptJudged('unvouched-code', null, {
        object: { kind: 'Catalog', ...(name !== undefined && { name }) },
        field: 'spec.trust',
        does: `labelling a catalog ${next}`,
        notDone,
      })
    : Effect.void;

/**
 * A catalog added from a source: its commit fetched and read as a plugin marketplace or a skill repository, and kept under its name with
 * the trust label asked, `unreviewed` where none. Refused as `Invalid` for a source that is none, a folder, a repository of no shape
 * or a fetch the place refused; as `AlreadyExists` for a name or a repository already held; as `Forbidden`, before anything is fetched,
 * for a label that vouches by a caller who does not hold `unvouched-code`.
 */
export const CATALOGS_ADD: Served<Catalog, CatalogAddInput> = {
  ...CATALOGS_ADD_WORDS,
  input: CatalogAddInput,
  handler: ({ source, ref, name, trust }) =>
    Effect.gen(function* () {
      const door = (yield* CatalogDoor).catalogs;
      const read = yield* repositoryOf(source);
      if (name !== undefined) {
        const bad = agentNameRefusal(name);
        if (bad !== undefined) return yield* Effect.fail(new Invalid({ message: `--name ${bad}`, details: { kind: 'Catalog', name } }));
      }
      yield* vouchJudged(name, null, trust ?? 'unreviewed', 'Nothing was added.');
      const held = yield* door.list();
      const same = held.find((record) => sameRepository(record.read.url) === sameRepository(read.url));
      if (same !== undefined)
        return yield* Effect.fail(
          new AlreadyExists({
            message: `${read.url} is already the catalog ${same.name}: read it again with nemia catalogs update ${same.name}, or remove it first with nemia delete catalog ${same.name}.`,
            details: { kind: 'Catalog', name: same.name },
          }),
        );
      const catalog = yield* readOf(read.url, ref ?? read.ref, name ?? null);
      const written = yield* door.write({
        name: catalog.name,
        since: new Date().toISOString(),
        spec: { source, ...(ref === undefined ? {} : { ref }), trust: trust ?? 'unreviewed' },
        read: catalog.read,
      });
      return yield* served(written);
    }),
};

/**
 * A catalog read again at the tip of its ref, keeping its spec and when it was added: the spec kept is the one held when the write is
 * made, not the one held before the fetch, so a label set meanwhile stays; a write over another's is refused as `Conflict`.
 */
export const CATALOGS_UPDATE: Served<Catalog, CatalogUpdateInput> = {
  ...CATALOGS_UPDATE_WORDS,
  input: CatalogUpdateInput,
  handler: ({ name }) =>
    Effect.gen(function* () {
      const record = yield* heldCatalog(name);
      const again = yield* readOf(record.read.url, record.spec.ref ?? null, name);
      const fresh = yield* heldCatalog(name);
      const written = yield* (yield* CatalogDoor).catalogs.write({ ...fresh, read: again.read });
      return yield* served(written);
    }),
};

/**
 * A catalog's trust label written, at the resourceVersion read where one is given. Its source and ref are the catalog's own: a write
 * naming others is refused as `Invalid`, naming remove and add; a resourceVersion that is not the held one as `Conflict`; a label that
 * vouches for it anew, as `Forbidden`, by a caller who does not hold `unvouched-code`. Under `dryRun`,
 * after those checks, the catalog as it would be is answered and nothing is written.
 */
export const CATALOGS_TRUST: Served<Catalog, CatalogTrustInput> = {
  ...CATALOGS_TRUST_WORDS,
  input: CatalogTrustInput,
  handler: ({ name, trust, source, ref, resourceVersion, dryRun }) =>
    Effect.gen(function* () {
      const record = yield* heldCatalog(name);
      const home = yield* StoreRoot;
      if (resourceVersion !== undefined && (yield* atRevisions('Catalog', home)).stamp(undefined, name) !== resourceVersion)
        return yield* Effect.fail(
          new Conflict({
            message: `the catalog ${name} was written since you read it: read it again with nemia get catalog ${name}, and write it from that.`,
            details: { kind: 'Catalog', name },
          }),
        );
      if ((source !== undefined && source !== record.spec.source) || (ref !== undefined && ref !== (record.spec.ref ?? undefined)))
        return yield* Effect.fail(
          new Invalid({
            message: `a catalog's source and ref are not changed by a write: remove it with nemia delete catalog ${name}, then add it again with nemia catalogs add <source>.`,
            details: { kind: 'Catalog', name },
          }),
        );
      yield* vouchJudged(name, record.spec.trust, trust, 'Its label was not changed.');
      const labelled = { ...record, spec: { ...record.spec, trust } };
      if (dryRun === DRY_RUN_ALL) return yield* served(labelled);
      const written = yield* (yield* CatalogDoor).catalogs.write(labelled);
      return yield* served(written);
    }),
};

/** Every catalog as an object, by name. */
export const catalogsList = Effect.gen(function* () {
  const home = yield* StoreRoot;
  const at = yield* atRevisions('Catalog', home);
  const records = yield* (yield* CatalogDoor).catalogs.list();
  return yield* Effect.forEach(records, (record) => Effect.map(usesOf(home, record), (uses) => objectOf(record, at, home, uses)));
});

/**
 * The catalog `name` as an object; `NotFound` where none is held.
 * @param name The catalog's name.
 */
export const catalogGet = (name: string) => Effect.flatMap(heldCatalog(name), served);

/**
 * The catalog `name` removed, as the object it was; `NotFound` where none is held. Skills installed from it stay installed.
 * @param name The catalog's name.
 */
export const catalogRemove = (name: string) =>
  Effect.gen(function* () {
    const record = yield* heldCatalog(name);
    const gone = yield* served(record);
    yield* (yield* CatalogDoor).catalogs.remove(name);
    return gone;
  });

/** What an installed skill's origin says of its catalog: the name, the label now and the repository, for each catalog held. */
export type CatalogHeld = { readonly name: string; readonly trust: CatalogTrust; readonly url: string };

/** Each catalog held, as `installedOf` matches an installed skill's repository against. */
export const catalogsHeld = Effect.gen(function* () {
  const records = yield* (yield* CatalogDoor).catalogs.list();
  return records.map((record) => ({ name: record.name, trust: record.spec.trust, url: record.read.url }) satisfies CatalogHeld);
});
