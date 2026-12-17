/**
 * The Catalog door: the one way a program reads and writes the catalogs, a row of the keyspace's `catalogs` table each,
 * holding when it was added, its spec (the source, the ref, the trust label) and what was read of its repository (`CatalogReadRecord`:
 * the commit, when, the shape and the items). An Effect service, `CatalogDoor`, its default rooted (`rootedDoor`). A read answers the
 * record alone, so no list waits on the network.
 */
import { Context, Effect, Result, Schema } from 'effect';
import { CATALOG_ITEM_KINDS, CATALOG_SHAPES, CatalogSpec, SKILL_SOURCE_TYPES } from 'objects';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { agentNameRefusal } from '../agents/agents.ts';
import type { Keyspace } from '../keyspace/keyspace.store.ts';
import { docRow, docRows, dropDocRow } from '../keyspace/rows.store.ts';
import { firstRefusal } from '../record/record.store.ts';
import { AlreadyExists, Conflict, Invalid, type Refusal } from '../refusal/refusal.ts';
import { rootedKeyspace } from '../role/role.store.ts';

/** One item of a catalog as kept: what was read, and never whether it is installed, which is read from the lock when it is asked. */
const StoredItem = Schema.Struct({
  name: Schema.String,
  kind: Schema.Literals(CATALOG_ITEM_KINDS),
  description: Schema.NullOr(Schema.String),
  path: Schema.NullOr(Schema.String),
  source: Schema.NullOr(Schema.String),
});
type StoredItem = typeof StoredItem.Type;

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
type CatalogReadRecord = typeof StoredRead.Type;

/**
 * A catalog as the store keeps it: its name, when it was added, its spec and what was read. A record read carries the revision it was
 * read at, which its write is made at, so a write over another's is refused; a new record carries none, and its write is refused where
 * the name is held.
 */
export type CatalogRecord = {
  readonly name: string;
  readonly revision?: number;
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
  if (bad !== undefined) throw new Invalid({ message: bad, details: { kind: 'Catalog', name } });
};

/**
 * A write refused because the name is held (`AlreadyExists`), or the record was written by another since it was read (`Conflict`),
 * each naming the fix.
 */
const raced = (name: string, revision: number | undefined) => () =>
  (revision === undefined
    ? new AlreadyExists({
        message: `a catalog named ${name} is already held: add this one under another name with nemia catalogs add <source> --name <name>.`,
        details: { kind: 'Catalog', name },
      })
    : new Conflict({
        message: `the catalog ${name} was written by another since it was read: read the catalog again with nemia get catalog ${name}, and write it from that.`,
        details: { kind: 'Catalog', name },
      })) satisfies Refusal as Refusal;

/** The record `text` holds as the catalog `name`, or why it is none, naming the catalog and the fix. */
function recordIn(text: string, name: string, revision: number) {
  const key = `the catalog ${name}`;
  const file = Schema.Struct({ since: Schema.String, spec: CatalogSpec, read: StoredRead });
  const fix = 'add the catalog again with nemia catalogs add, after removing it with nemia delete catalog';
  const json = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(text);
  if (Result.isFailure(json)) throw new Invalid({ message: `${key} is not JSON: ${fix}.`, details: { kind: 'Catalog', name } });
  const read = Schema.decodeUnknownResult(file)(json.success);
  if (Result.isFailure(read)) {
    const { path: at, words } = firstRefusal(file, json.success);
    throw new Invalid({
      message: `${key}: ${at.length ? `its ${at.join('.')} ` : ''}${words}: ${fix}.`,
      details: { kind: 'Catalog', name },
    });
  }
  return { name, revision, since: read.success.since, spec: read.success.spec, read: read.success.read } satisfies CatalogRecord;
}

/**
 * The collection of the keyspace `open` opens when a method runs, as the door's shape; a read asks `held`, and answers none where it
 * answers no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the records are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 */
function catalogRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  return {
    catalogs: {
      list: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          const out: CatalogRecord[] = [];
          for (const row of yield* docRows(keyspace, 'catalogs'))
            out.push(yield* fromThrow(() => recordIn(row.doc, row.name, row.revision)));
          return out;
        }),
      read: (name) =>
        Effect.gen(function* () {
          yield* fromThrow(() => named(name));
          const keyspace = yield* held;
          const row = keyspace === undefined ? undefined : yield* docRow(keyspace, 'catalogs', name);
          return row === undefined ? undefined : yield* fromThrow(() => recordIn(row.doc, name, row.revision));
        }),
      write: (record) =>
        Effect.gen(function* () {
          yield* fromThrow(() => named(record.name));
          const keyspace = yield* open;
          const doc = JSON.stringify({ since: record.since, spec: record.spec, read: record.read });
          yield* keyspace
            .within((tx) =>
              tx.put('catalogs', {
                verb: record.revision === undefined ? 'create' : 'update',
                namespace: '',
                name: record.name,
                expected: record.revision ?? null,
                columns: { doc },
                files: [],
              }),
            )
            .pipe(Effect.mapError(raced(record.name, record.revision)));
          return record;
        }),
      remove: (name) =>
        Effect.gen(function* () {
          yield* fromThrow(() => named(name));
          const keyspace = yield* held;
          if (keyspace === undefined) return false;
          return yield* keyspace.within((tx) => dropDocRow(tx, 'catalogs', name)).pipe(Effect.mapError(raced(name, 0)));
        }),
    },
  } satisfies CatalogDoorShape;
}

/**
 * The door over `door`: each write's spec checked by its Schema before it is written.
 * @param door The collection as the door's shape, read and written through.
 */
function catalogDoorOver(door: CatalogDoorShape) {
  return {
    catalogs: {
      ...door.catalogs,
      write: (record) =>
        Effect.flatMap(
          checked(CatalogSpec, () => ({ words: `the catalog ${record.name}`, kind: 'Catalog', name: record.name }))(record.spec),
          () => door.catalogs.write(record),
        ),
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
