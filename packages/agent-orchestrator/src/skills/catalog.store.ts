/**
 * The Catalog door: the one way a program reads and writes the catalogs, a record of the keyspace each at `/registry/catalogs/<name>`,
 * holding when it was added, its spec (the source, the ref, the trust label) and what was read of its repository (`CatalogReadRecord`: the
 * commit, when, the shape and the items). An Effect service, `CatalogDoor`, its default rooted (`rootedDoor`);. A read answers the record alone, so no list waits on the network. Beside it, `catalogReadIn`, what a fetched
 * tree holds of a catalog: the marketplace file read leniently and each skill folder with its description.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Result, Schema } from 'effect';
import { CATALOG_ITEM_KINDS, CATALOG_SHAPES, CatalogSpec, SKILL_SOURCE_TYPES } from 'objects';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { agentNameRefusal } from '../agents/agents.ts';
import type { Keyspace } from '../keyspace/keyspace.store.ts';
import { firstRefusal } from '../record/record.store.ts';
import { Conflict, Invalid, type Refusal } from '../refusal/refusal.ts';
import { rootedKeyspace } from '../role/role.store.ts';
import type { CatalogRead, MarketplaceEntry, MarketplaceRead } from '../../contracts/skill-catalog.contract.ts';
import { keyOf, skillFoldersIn } from './install.store.ts';

/** Where the catalogs are kept in the keyspace. */
const PREFIX = '/registry/catalogs/';

/** One item of a catalog as kept: what was read, and never whether it is installed, which is read from the lock when it is asked. */
const StoredItem = Schema.Struct({
  name: Schema.String,
  kind: Schema.Literals(CATALOG_ITEM_KINDS),
  description: Schema.NullOr(Schema.String),
  path: Schema.NullOr(Schema.String),
  source: Schema.NullOr(Schema.String),
});
export type StoredItem = typeof StoredItem.Type;

/** What was read of a catalog's repository, as kept. */
const StoredRead = Schema.Struct({
  url: Schema.String,
  sourceType: Schema.Literals(SKILL_SOURCE_TYPES),
  shape: Schema.Literals(CATALOG_SHAPES),
  ref: Schema.String,
  commit: Schema.String,
  readAt: Schema.String,
  items: Schema.Array(StoredItem),
});
export type CatalogReadRecord = typeof StoredRead.Type;

/** A catalog as the store keeps it: its name, when it was added, its spec and what was read. */
export type CatalogRecord = {
  readonly name: string;
  readonly since: string;
  readonly spec: CatalogSpec;
  readonly read: CatalogReadRecord;
};

/** The Catalog door's shape: the one collection. */
export type CatalogDoorShape = {
  readonly catalogs: {
    readonly list: () => Effect.Effect<readonly CatalogRecord[], Refusal>;
    readonly read: (name: string) => Effect.Effect<CatalogRecord | undefined, Refusal>;
    readonly write: (record: CatalogRecord) => Effect.Effect<CatalogRecord, Refusal>;
    readonly remove: (name: string) => Effect.Effect<boolean, Refusal>;
  };
};

/** The name refused (`Invalid`) where it is no object's name. */
const named = (name: string) => {
  const bad = agentNameRefusal(name);
  if (bad !== undefined) throw new Invalid({ message: bad });
};

/** A write raced by another between its read and its write, as a refusal. */
const raced = (err: { readonly key: string }) =>
  new Conflict({ message: `${err.key} was written by another while it was written here: run again.` }) satisfies Refusal as Refusal;

/** The record `text` holds under `key`, or why it is none, naming the key and the fix. */
function recordIn(text: string, key: string, name: string) {
  const file = Schema.Struct({ since: Schema.String, spec: CatalogSpec, read: StoredRead });
  const fix = 'add the catalog again with nemia catalogs add, after removing it with nemia delete catalog';
  const json = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(text);
  if (Result.isFailure(json)) throw new Invalid({ message: `the record ${key} is not JSON: ${fix}.` });
  const read = Schema.decodeUnknownResult(file)(json.success);
  if (Result.isFailure(read)) {
    const { path: at, words } = firstRefusal(file, json.success);
    throw new Invalid({ message: `the record ${key}: ${at.length ? `its ${at.join('.')} ` : ''}${words}: ${fix}.` });
  }
  return { name, since: read.success.since, spec: read.success.spec, read: read.success.read } satisfies CatalogRecord;
}

/**
 * The collection of the keyspace `open` opens when a method runs, as the door's shape; a read asks `held`, and answers none where it
 * answers no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the records are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 */
export function catalogRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  return {
    catalogs: {
      list: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          const { records } = yield* keyspace.list(PREFIX);
          const out: CatalogRecord[] = [];
          for (const record of records) {
            out.push(yield* fromThrow(() => recordIn(record.value, record.key, record.key.slice(PREFIX.length))));
          }
          return out;
        }),
      read: (name) =>
        Effect.gen(function* () {
          yield* fromThrow(() => named(name));
          const keyspace = yield* held;
          const record = keyspace === undefined ? undefined : yield* keyspace.get(`${PREFIX}${name}`);
          return record === undefined ? undefined : yield* fromThrow(() => recordIn(record.value, record.key, name));
        }),
      write: (record) =>
        Effect.gen(function* () {
          yield* fromThrow(() => named(record.name));
          const keyspace = yield* open;
          const key = `${PREFIX}${record.name}`;
          const value = JSON.stringify({ since: record.since, spec: record.spec, read: record.read });
          yield* keyspace
            .within((tx) =>
              Effect.flatMap(tx.get(key), (there) => tx.write(key, { verb: there === undefined ? 'create' : 'update', expected: null, value })),
            )
            .pipe(Effect.mapError(raced));
          return record;
        }),
      remove: (name) =>
        Effect.gen(function* () {
          yield* fromThrow(() => named(name));
          const keyspace = yield* held;
          if (keyspace === undefined) return false;
          const key = `${PREFIX}${name}`;
          return yield* keyspace
            .within((tx) =>
              Effect.flatMap(tx.get(key), (there) =>
                there === undefined ? Effect.succeed(false) : Effect.as(tx.write(key, { verb: 'delete', expected: null, value: '' }), true),
              ),
            )
            .pipe(Effect.mapError(raced));
        }),
    },
  } satisfies CatalogDoorShape;
}

/**
 * The door over `door`: each write's spec checked by its Schema before it is written.
 * @param door The collection as the door's shape, read and written through.
 */
export function catalogDoorOver(door: CatalogDoorShape) {
  return {
    catalogs: {
      ...door.catalogs,
      write: (record) =>
        Effect.flatMap(checked(CatalogSpec, () => `the catalog ${record.name}`)(record.spec), () => door.catalogs.write(record)),
    },
  } satisfies CatalogDoorShape;
}

/** The Catalog door, as the service a program yields: rooted, refused `Invalid` where the program was given no store root. */
export const CatalogDoor = Context.Reference<CatalogDoorShape>('agent-orchestrator/CatalogDoor', {
  defaultValue: () =>
    rootedDoor((root) => {
      const { open, held } = rootedKeyspace(root);
      return catalogDoorOver(catalogRecords(open, held));
    }, 'Catalog door'),
});

/** Where Claude Code keeps a marketplace's file in the repository. */
const MARKETPLACE_FILE = path.join('.claude-plugin', 'marketplace.json');

/** A value that is a record. */
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The non-empty string `value` is, or null. */
const textOf = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : null);

/** A plugin's `source` said as words: a path as written, a GitHub repository by its `repo`, a URL by `url` and its `path`, any other kind by its name. */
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

/** The marketplace file `text` holds, as the contract reads it: lenient on what Claude Code allows, refusing what it does not read. */
function marketplaceOf(text: string): MarketplaceRead {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    return { kind: 'unread', message: `not JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!isRecord(json) || !Array.isArray(json.plugins)) return { kind: 'unread', message: 'it has no plugins array' };
  const plugins = json.plugins.map(
    (plugin: unknown) =>
      ({
        name: isRecord(plugin) ? textOf(plugin.name) : null,
        description: isRecord(plugin) ? textOf(plugin.description) : null,
        source: isRecord(plugin) ? sourceWords(plugin.source) : null,
      }) satisfies MarketplaceEntry,
  );
  return { kind: 'read', name: textOf(json.name), plugins };
}

/**
 * What the fetched repository `tree` holds of a catalog: its marketplace file, read, and each folder holding a SKILL.md with its
 * description.
 * @param tree The folder the repository's commit was written into.
 * @param url The repository's URL, as the source read.
 * @param asked The name the person asked for, null where none.
 */
export function catalogReadIn(tree: string, url: string, asked: string | null) {
  const file = path.join(tree, MARKETPLACE_FILE);
  const marketplace = fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ? marketplaceOf(fs.readFileSync(file, 'utf8')) : null;
  const skills =
    marketplace === null
      ? skillFoldersIn(tree).map((folder) => ({
          path: folder.path,
          name: folder.name,
          description: keyOf(path.join(tree, folder.path, 'SKILL.md'), 'description'),
        }))
      : [];
  return { asked, url, marketplace, skills } satisfies CatalogRead;
}
