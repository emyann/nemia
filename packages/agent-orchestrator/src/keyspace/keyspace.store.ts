/**
 * The keyspace: the orchestrator's store of records, one SQLite file (`<store>/db/state.db`), opened through Effect's SQL client
 * (`@effect/sql-sqlite-node`, over `node:sqlite`) and laid out as Kine lays it out: one table `kine`, every write a new row whose `id` is
 * the store's next revision, the row it follows named by `prev_revision`, a delete a tombstone row, superseded rows compacted away.
 * Each write is decided by `keyspaceWrite` (`keyspace.ts`, proved by `contracts/keyspace.contract.ts`) inside the transaction that read
 * the key and the head (`BEGIN IMMEDIATE`), so the check and the write are one step; a transaction of several writes decides each against
 * the head the one before it left, and is rolled back whole on the first refusal. The file is in write-ahead-log mode with
 * `synchronous=FULL`, so a write that was answered is on disk, and waits 30 s for another process's lock, as Kine does.
 *
 * A record that holds what is larger than a record names it by a pointer: the write says the keys its record points to (`points`), and the
 * store keeps the current pointers of each live key beside Kine's table, in `kine_pointers` (one row a key and a key it points to). It is
 * current state, not history: a compaction leaves it as it is and a watch never reads it. Each write's pointers are judged by
 * `pointersHold` once `keyspaceWrite` wrote it, in the same transaction, so a record never points to a key that is not live, and a key a
 * live record points to is never deleted (`KeyRefused`, `dangling` and `referenced`, naming the key at fault in `pointer`).
 *
<<<<<<< HEAD
 * Beside Kine's table the file holds the tables of the kinds that have moved out of it (`tables.store.ts`: `files`, `proposals`, `runs`,
 * `card_claims`, `run_forgetting`, `cards`, `card_tries`, `subscriptions`, `deliveries`, `catalogs`, `roles`, `cluster_roles`,
 * `role_bindings` and `cluster_role_bindings`, with `proposal_objects`, `card_files` and `binding_subjects` hanging from them, each row
=======
 * Beside Kine's table the file holds the workflow feed (`feed`, one row a line, and `feed_imports`, the digests of the files
 * imported into it: the Feed door's, `src/feed/feed.store.ts`; it is no kind and moves no revision), and the tables of the kinds
 * that have moved out of it (`tables.store.ts`: `files`, `proposals`, `runs`,
 * `card_claims`, `run_forgetting`, `cards`, `card_tries`, `subscriptions`, `deliveries` and `catalogs`, with `proposal_objects` and
 * `card_files` hanging from them, each row
>>>>>>> main-worktree/HEAD
 * written by one shared write in the transaction of the keyspace), on the one revision counter of the store (`store_revision`: the head,
 * which every write of both layouts moves, and the revision compacted up to). A write of a table adds a row to the change log
 * (`changes`), which a watch of the kind replays beside Kine's rows; the revision a kind moved at is in `kind_moves`, and a watch from
 * before it is refused `gone`. The heads of the sweeps are in `sweeps`.
 *
 * The table changes over releases by Effect's Migrator, its migrations `KEYSPACE_MIGRATIONS`: a change of the table is a migration
 * appended there, after which `docs/database.md` is written again by `node packages/agent-orchestrator/test/database-schema.ts`. The
 * Migrator applies what a file lacks and skips a file a newer release wrote; the loader refuses that file
 * (`schemaDue`), inside the Migrator's own transaction, and the open is refused `Invalid`, naming `nemia upgrade`, the file untouched.
 *
 * One client per file per process (`keyspaceAt`), kept for the process's life; a failed open is not kept, so the next asks again, and
 * `:memory:` is a fresh database each time. A `SqlError` is a defect: the program dies of it, as `fromThrow` treats any throw that is
 * not a refusal.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SqliteClient, SqliteMigrator } from '@effect/sql-sqlite-node';
import { Context, Data, Duration, Effect, Layer, Scope, Semaphore } from 'effect';
import { SqlClient, SqlError } from 'effect/sql';
import { Invalid } from '../refusal/refusal.ts';
import { ACCESS_MIGRATION } from './access-tables.store.ts';
import {
  docRecordAt,
  docRecordsOf,
  CARDS_MIGRATION,
  RUNS_MIGRATION,
  TRIES_MIGRATION,
  tableWrite,
  type Cell,
  type DocRecord,
  type TableRefused,
  type TableRowAt,
  type TableWriteOf,
} from './tables.store.ts';
import { DOC_TABLES, isDocTable, pastPrefix, tableKeyOf, tableOfKey, tableRowOf, type DocTable, type TableName } from './keyspace.ts';

export type { Cell, DocRecord } from './tables.store.ts';
export { tableKeyOf } from './keyspace.ts';
import { writesPublished } from '../pace/pace.store.ts';
import {
  compactTo,
  keyspaceWrite,
  pointersHold,
  schemaDue,
  watchStart,
  type Held,
  type PointerRefusal,
  type WriteRefusal,
  type WriteVerb,
} from './keyspace.ts';

/** The largest record the keyspace holds, in bytes: 1.5 MiB, etcd's limit. */
export const RECORD_CEILING = 1_572_864;

/** The keyspace's migrations, by `<id>_<name>`, each run once in id order by Effect's Migrator: a table change is one appended here. */
export const KEYSPACE_MIGRATIONS = {
  '0001_kine': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE IF NOT EXISTS kine
(
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT,
	created INTEGER,
	deleted INTEGER,
	create_revision INTEGER,
	prev_revision INTEGER,
	lease INTEGER,
	value BLOB,
	old_value BLOB
)`;
    yield* sql`CREATE INDEX IF NOT EXISTS kine_name_index ON kine (name)`;
    yield* sql`CREATE INDEX IF NOT EXISTS kine_name_id_index ON kine (name,id)`;
    yield* sql`CREATE INDEX IF NOT EXISTS kine_id_deleted_index ON kine (id,deleted)`;
    yield* sql`CREATE INDEX IF NOT EXISTS kine_prev_revision_index ON kine (prev_revision)`;
    yield* sql`CREATE UNIQUE INDEX IF NOT EXISTS kine_name_prev_revision_uindex ON kine (name, prev_revision)`;
    yield* sql`CREATE INDEX IF NOT EXISTS kine_id_compact_rev_key_with_prev_revision_index ON kine(id, name, prev_revision) WHERE name != 'compact_rev_key' AND prev_revision != 0`;
  }),
  '0002_pointers': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE IF NOT EXISTS kine_pointers
(
	name TEXT NOT NULL,
	target TEXT NOT NULL,
	PRIMARY KEY (name, target)
)`;
    yield* sql`CREATE INDEX IF NOT EXISTS kine_pointers_target_index ON kine_pointers (target)`;
  }),
  '0003_sweeps': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE IF NOT EXISTS kine_sweeps
(
	head INTEGER NOT NULL,
	at INTEGER NOT NULL
)`;
  }),
  '0004_tables': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE store_revision (head INTEGER NOT NULL, compacted INTEGER NOT NULL)`;
    yield* sql`INSERT INTO store_revision (head, compacted) VALUES (
      COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'kine'), 0),
      COALESCE((SELECT prev_revision FROM kine WHERE name = 'compact_rev_key'), 0))`;
    yield* sql`DELETE FROM kine WHERE name = 'compact_rev_key'`;
    yield* sql`CREATE TABLE changes
(
	revision INTEGER PRIMARY KEY,
	kind TEXT NOT NULL,
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	created_revision INTEGER NOT NULL,
	deleted INTEGER NOT NULL
)`;
    yield* sql`CREATE INDEX changes_kind_revision_index ON changes (kind, revision)`;
    yield* sql`CREATE TABLE kind_moves (kind TEXT PRIMARY KEY, revision INTEGER NOT NULL)`;
    yield* sql`ALTER TABLE kine_sweeps RENAME TO sweeps`;
  }),
  '0005_files': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE files
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	digest TEXT NOT NULL,
	size INTEGER NOT NULL,
	created_at TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`;
    yield* sql`INSERT INTO files (namespace, name, revision, created_revision, digest, size, created_at, doc)
      SELECT substr(kv.name, 17, instr(substr(kv.name, 17), '/') - 1), substr(kv.name, 17 + instr(substr(kv.name, 17), '/')),
        kv.id, kv.create_revision, COALESCE(json_extract(kv.value, '$.digest'), ''), COALESCE(json_extract(kv.value, '$.size'), 0),
        COALESCE(json_extract(kv.value, '$.createdAt'), ''), CAST(kv.value AS TEXT)
      FROM kine AS kv
      JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv WHERE mkv.name >= '/registry/files/' AND mkv.name < '/registry/files0' GROUP BY mkv.name) AS maxkv
      ON maxkv.id = kv.id
      WHERE kv.deleted = 0`;
    yield* sql`DELETE FROM kine WHERE name >= '/registry/files/' AND name < '/registry/files0'`;
    yield* sql`INSERT INTO kind_moves (kind, revision) VALUES ('files', (SELECT head FROM store_revision))`;
  }),
  '0006_proposals': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE proposals
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	phase TEXT NOT NULL,
	title TEXT NOT NULL,
	proposed_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	objects_file TEXT NOT NULL,
	result_file TEXT,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name),
	FOREIGN KEY (namespace, objects_file) REFERENCES files (namespace, name),
	FOREIGN KEY (namespace, result_file) REFERENCES files (namespace, name)
)`;
    yield* sql`CREATE INDEX proposals_phase_index ON proposals (namespace, phase)`;
    yield* sql`CREATE TABLE proposal_objects
(
	namespace TEXT NOT NULL,
	proposal TEXT NOT NULL,
	side TEXT NOT NULL,
	ord INTEGER NOT NULL,
	kind TEXT NOT NULL,
	name TEXT NOT NULL,
	verb TEXT,
	doc TEXT NOT NULL,
	added INTEGER,
	removed INTEGER,
	PRIMARY KEY (namespace, proposal, side, ord),
	FOREIGN KEY (namespace, proposal) REFERENCES proposals (namespace, name) ON DELETE CASCADE
)`;
    yield* sql`INSERT INTO kind_moves (kind, revision) VALUES ('proposals', (SELECT head FROM store_revision))`;
  }),
  '0007_factories': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    for (const table of DOC_TABLES) {
      const prefix = `/registry/${table}/`;
      yield* sql.unsafe(`CREATE TABLE ${table}
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`);
      yield* sql.unsafe(
        `INSERT INTO ${table} (namespace, name, revision, created_revision, doc)
      SELECT '', substr(kv.name, ?), kv.id, kv.create_revision, CAST(kv.value AS TEXT)
      FROM kine AS kv
      JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv WHERE mkv.name >= ? AND mkv.name < ? GROUP BY mkv.name) AS maxkv
      ON maxkv.id = kv.id
      WHERE kv.deleted = 0`,
        [prefix.length + 1, prefix, pastPrefix(prefix)],
      );
      yield* sql.unsafe(`DELETE FROM kine_pointers WHERE name >= ? AND name < ?`, [prefix, pastPrefix(prefix)]);
      yield* sql.unsafe(`DELETE FROM kine WHERE name >= ? AND name < ?`, [prefix, pastPrefix(prefix)]);
      yield* sql.unsafe(`INSERT INTO kind_moves (kind, revision) VALUES (?, (SELECT head FROM store_revision))`, [table]);
    }
    yield* sql`DELETE FROM kine_pointers WHERE name >= '/registry/revisions/' AND name < '/registry/revisions0'`;
    yield* sql`DELETE FROM kine WHERE name >= '/registry/revisions/' AND name < '/registry/revisions0'`;
  }),
  '0008_runs': RUNS_MIGRATION,
  '0009_tries': TRIES_MIGRATION,
  '0010_cards': CARDS_MIGRATION,
  '0011_feed': Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE feed (id INTEGER PRIMARY KEY AUTOINCREMENT, line TEXT NOT NULL)`;
    yield* sql`CREATE TABLE feed_imports
(
	digest TEXT PRIMARY KEY,
	lines INTEGER NOT NULL,
	skipped INTEGER NOT NULL,
	at TEXT NOT NULL
)`;
  }),
  '0012_access': ACCESS_MIGRATION,
} satisfies Record<string, Effect.Effect<void, unknown, SqlClient.SqlClient>>;

/** The highest migration the code knows: the id of the last of `KEYSPACE_MIGRATIONS`. */
export const KEYSPACE_SCHEMA = Math.max(...Object.keys(KEYSPACE_MIGRATIONS).map((key) => Number.parseInt(key, 10)));

/** A record as the keyspace holds it: its key, its value, its revision (`modRevision`) and its life's first (`createRevision`). */
export type KeyRecord = { readonly key: string; readonly value: string; readonly revision: number; readonly createRevision: number };

/** A change a watch replays: the record a row holds, and whether the row deletes its key. */
type KeyChange = KeyRecord & { readonly deleted: boolean };

/**
 * A write of one key: its verb, the revision the writer read it at (null where it names none), the record's value, and the keys of the
 * records its record points to (`points`, none where it is not given; a delete's are not read), which replace those it pointed to.
 */
export type KeyWriteOf = {
  readonly verb: WriteVerb;
  readonly expected: number | null;
  readonly value: string;
  readonly points?: readonly string[];
};

/**
 * A write the keyspace refused: why (`WriteRefusal`, or `PointerRefusal` for its pointers), the key, the revision the key is at (null
 * where it holds none live), and the key at fault for a pointer's refusal (`pointer`: the key a `dangling` record points to that is not
 * live, or a live record that points to the key a `referenced` delete would delete), null for any other.
 */
export class KeyRefused extends Data.TaggedError('KeyRefused')<{
  readonly refusal: WriteRefusal | PointerRefusal;
  readonly key: string;
  readonly at: number | null;
  readonly pointer: string | null;
}> {}

/** A watch's answer: the changes after the revision it asked from, or why it cannot start there. */
type Since = { readonly changes: readonly KeyChange[]; readonly head: number } | { readonly refused: 'gone' | 'ahead' };

/**
 * Reads, and where a transaction allows it writes, the rows of a kind's own table (`files`, `proposals` and the rows beside them) as SQL
 * text with `?` parameters; a table's rows are written through `KeyTxn.put`, `run` being for the rows that hang from them
 * (`proposal_objects`), which no revision names.
 */
type KeyRows = {
  readonly all: <A extends object>(text: string, params?: readonly Cell[]) => Effect.Effect<readonly A[]>;
  readonly run: (text: string, params?: readonly Cell[]) => Effect.Effect<void>;
};

/** The reads and writes of one transaction (`Keyspace.within`): the store's own, opening no transaction of their own. */
export type KeyTxn = {
  readonly get: (key: string) => Effect.Effect<KeyRecord | undefined>;
  readonly list: (prefix: string) => Effect.Effect<readonly KeyRecord[]>;
  readonly write: (key: string, write: KeyWriteOf) => Effect.Effect<KeyRecord, KeyRefused>;
  /** The record of a doc table's row named by its key, undefined where none. */
  readonly docGet: (key: string) => Effect.Effect<DocRecord | undefined>;
  /** Every record of a doc table, by key. */
  readonly docList: (table: DocTable, under?: string) => Effect.Effect<readonly DocRecord[]>;
  /** A doc table's row, named by its key, written as the text says (`put` with `{ doc }`): refused `KeyRefused` as `keyspaceWrite` says. */
  readonly docWrite: (key: string, write: KeyWriteOf) => Effect.Effect<DocRecord, KeyRefused>;
  /** A row of a table written (`tableWrite`): the revision it is at, its change logged, refused `KeyRefused` naming the row's key. */
  readonly put: (table: TableName, write: TableWriteOf) => Effect.Effect<TableRowAt, KeyRefused>;
  readonly rows: KeyRows;
  /** The store's head as this transaction reads it. */
  readonly head: Effect.Effect<number>;
};

/** A change of the log a watch replays: the row it names and the revision it was written at. */
type TableChange = {
  readonly table: TableName;
  readonly namespace: string;
  readonly name: string;
  readonly revision: number;
  readonly createRevision: number;
  readonly deleted: boolean;
  readonly was: string | null;
};

/** A kind's watch answer: the rows of its prefixes (each tagged by it) and the change log's rows after the revision, or why not. */
type SinceKind =
  | {
      readonly changes: readonly (KeyChange & { readonly prefix: string })[];
      readonly tableChanges: readonly TableChange[];
      readonly head: number;
    }
  | { readonly refused: 'gone' | 'ahead' };

/** The keyspace of one file, each method an Effect; `settings` its connection's journal mode and synchronous level, as SQLite says. */
export type Keyspace = {
  readonly head: Effect.Effect<number>;
  readonly get: (key: string) => Effect.Effect<KeyRecord | undefined>;
  readonly list: (prefix: string) => Effect.Effect<{ readonly records: readonly KeyRecord[]; readonly revision: number }>;
  readonly keys: (prefix: string) => Effect.Effect<readonly string[]>;
  /** The record of a doc table's row named by its key, undefined where none. */
  readonly docGet: (key: string) => Effect.Effect<DocRecord | undefined>;
  /** Every record of a doc table whose name begins with `under` (a range of its primary key), by key, and the head they were read at. */
  readonly docList: (
    table: DocTable,
    under?: string,
  ) => Effect.Effect<{ readonly records: readonly DocRecord[]; readonly revision: number }>;
  /** A doc table's row written as the text says, in a transaction of its own: refused `KeyRefused` as `keyspaceWrite` says. */
  readonly docWrite: (key: string, write: KeyWriteOf) => Effect.Effect<DocRecord, KeyRefused>;
  readonly revisions: (prefix: string) => Effect.Effect<ReadonlyMap<string, number>>;
  readonly touched: (prefix: string) => Effect.Effect<ReadonlyMap<string, number>>;
  readonly write: (key: string, write: KeyWriteOf) => Effect.Effect<KeyRecord, KeyRefused>;
  readonly txn: (writes: readonly (readonly [key: string, write: KeyWriteOf])[]) => Effect.Effect<readonly KeyRecord[], KeyRefused>;
  readonly within: <A, E>(body: (tx: KeyTxn) => Effect.Effect<A, E>) => Effect.Effect<A, E | KeyRefused>;
  readonly since: (revision: number, prefix: string) => Effect.Effect<Since>;
  /**
   * What a watch of a kind from `revision` replays, read in one transaction at one head: the rows under each of `prefixes` and the change
   * log's rows of `tables`, where `startOf` (given the revision, the compacted one, the revision the tables moved at and the head) says it
   * starts.
   */
  readonly sinceKind: (
    revision: number,
    sources: { readonly prefixes: readonly string[]; readonly tables: readonly TableName[] },
    startOf: (
      from: number,
      compacted: number,
      movedAt: number,
      head: number,
    ) => { readonly replayAfter: number } | { readonly refused: 'gone' | 'ahead' },
  ) => Effect.Effect<SinceKind>;
  /** The revision of each row of `table`, by `<namespace>/<name>`: the live rows, and the deleted ones the change log still holds. */
  readonly tableRevisions: (table: TableName) => Effect.Effect<ReadonlyMap<string, number>>;
  /** The highest revision of one row of `table`, live or in the change log (0 where neither holds it). */
  readonly tableRevision: (table: TableName, namespace: string, name: string) => Effect.Effect<number>;
  /** Reads of the rows of the tables, outside a transaction. */
  readonly rows: Pick<KeyRows, 'all'>;
  readonly before: (revision: number, prefix: string) => Effect.Effect<ReadonlyMap<string, string>>;
  readonly compact: (windowMs: number, now: number) => Effect.Effect<number>;
  /** The revision the store has compacted up to, 0 for a store that never was. */
  readonly compacted: Effect.Effect<number>;
  /** A consistent copy of the live file made at `file` (SQLite's `VACUUM INTO`); false, nothing written, where `file` exists. */
  readonly copyTo: (file: string) => Effect.Effect<boolean>;
  /**
   * The file rebuilt in place (SQLite's `VACUUM`), giving back the space deleted rows left; false where SQLite refused it, a lock held by
   * another connection, to be tried again.
   */
  readonly shrink: Effect.Effect<boolean>;
  readonly settings: Effect.Effect<{ readonly journal: string; readonly synchronous: number }>;
};

/** A row of `kine` as a read selects it. */
type Row = {
  readonly id: number;
  readonly name: string;
  readonly deleted: number;
  readonly create_revision: number;
  readonly value: string | Uint8Array | null;
};

/** A row's value as text: the keyspace writes text, and a blob is read as UTF-8. */
const textOf = (value: Row['value']) => (value === null ? '' : typeof value === 'string' ? value : Buffer.from(value).toString('utf8'));

/** A row as the record it holds. */
const recordOf = (row: Row) =>
  ({ key: row.name, value: textOf(row.value), revision: row.id, createRevision: row.create_revision }) satisfies KeyRecord;

/** The highest revision the store has given, by a write of Kine's table or of another: `store_revision`'s head, 0 for a new file. */
const headNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{ head: number }>`SELECT head FROM store_revision`;
  return rows[0]?.head ?? 0;
});

/** The revision the store has compacted up to: `store_revision`'s compacted, 0 where none was. */
const compactedNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{ compacted: number }>`SELECT compacted FROM store_revision`;
  return rows[0]?.compacted ?? 0;
});

/**
 * Dies where `key` (or a prefix of keys) is under a doc table, one that has moved out of Kine's with its keys kept: its rows are read
 * and written through the table (`KeyTxn.put`, `docGet`, `docList`, `docWrite`), so a read or a write of Kine's table here would see
 * or leave nothing another reader
 * sees. A defect of the caller, not a refusal.
 * @param key The key, or a prefix of keys.
 */
const kineOnly = (key: string) => {
  const table = tableOfKey(key);
  return table === undefined || !isDocTable(table)
    ? Effect.void
    : Effect.die(
        new Error(
          `${key} is held by the ${table} table, not by Kine's: read and write it through the table (\`put\`, \`docGet\`, \`docList\`, \`docWrite\`).`,
        ),
      );
};

/** The latest row of `key`, its tombstone included, or undefined where the store holds none. */
const latestRow = (key: string) =>
  Effect.gen(function* () {
    yield* kineOnly(key);
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<Row>`SELECT id, name, deleted, create_revision, value FROM kine WHERE name = ${key} ORDER BY id DESC LIMIT 1`;
    return rows[0];
  });

/** The keys among `targets` the store holds no live record of, each once, in the order given. */
const notLive = (targets: readonly string[]) =>
  Effect.gen(function* () {
    const missing: string[] = [];
    const sql = yield* SqlClient.SqlClient;
    for (const target of new Set(targets)) {
      const at = tableRowOf(target);
      if (at !== undefined) {
        const rows = yield* sql.unsafe(`SELECT 1 AS one FROM ${at.table} WHERE namespace = ? AND name = ?`, [at.namespace, at.name]);
        if (rows.length === 0) missing.push(target);
        continue;
      }
      const row = yield* latestRow(target);
      if (row === undefined || row.deleted !== 0) missing.push(target);
    }
    return missing;
  });

/** The live keys but `key` whose records point to `key`, by key. */
const referrersOf = (key: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<{
      readonly name: string;
    }>`SELECT name FROM kine_pointers WHERE target = ${key} AND name != ${key} ORDER BY name`;
    return rows.map((row) => row.name);
  });

/** One write decided against the key's latest row and the head, and appended as its row; refused `KeyRefused` as `keyspaceWrite` says. */
const writeOne = (key: string, write: KeyWriteOf) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const row = yield* latestRow(key);
    const held: Held | null =
      row === undefined ? null : { createRevision: row.create_revision, modRevision: row.id, deleted: row.deleted !== 0 };
    const decided = keyspaceWrite(
      held,
      { verb: write.verb, expected: write.expected, size: write.verb === 'delete' ? 0 : Buffer.byteLength(write.value, 'utf8') },
      yield* headNow,
      RECORD_CEILING,
    );
    const at = held === null || held.deleted ? null : held.modRevision;
    if ('refused' in decided) return yield* new KeyRefused({ refusal: decided.refused, key, at, pointer: null });
    const targets = write.verb === 'delete' ? [] : [...new Set(write.points ?? [])];
    const dangling = yield* notLive(targets);
    const referrers = write.verb === 'delete' ? yield* referrersOf(key) : [];
    const pointed = pointersHold({ verb: write.verb, dangling: dangling.length, referrers: referrers.length });
    if ('refused' in pointed)
      return yield* new KeyRefused({
        refusal: pointed.refused,
        key,
        at,
        pointer: (pointed.refused === 'dangling' ? dangling[0] : referrers[0]) ?? null,
      });
    const was = row === undefined ? '' : textOf(row.value);
    const value = write.verb === 'delete' ? was : write.value;
    const w = decided.written;
    yield* sql`INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value)
      VALUES (${w.revision}, ${key}, ${w.created ? 1 : 0}, ${w.deleted ? 1 : 0}, ${w.createRevision}, ${w.prevRevision}, 0, ${value}, ${was})`;
    yield* sql`UPDATE store_revision SET head = ${w.revision}`;
    yield* sql`DELETE FROM kine_pointers WHERE name = ${key}`;
    for (const target of targets) yield* sql`INSERT INTO kine_pointers (name, target) VALUES (${key}, ${target})`;
    return { key, value, revision: w.revision, createRevision: w.createRevision } satisfies KeyRecord;
  });

/**
 * Two records in their keys' order, as SQLite's binary collation orders the ASCII keys the keyspace holds. The list sorts here rather
 * than by `ORDER BY`, which copies every value into a temporary tree to sort them: 19 ms on a factory's 13 MB of proposals.
 */
const byKey = (a: KeyRecord, b: KeyRecord) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** The live keys that begin with `prefix`, by key, no value read: what a reader that asks only which keys there are pays. */
const keysUnder = (prefix: string) =>
  Effect.gen(function* () {
    yield* kineOnly(prefix);
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<{ readonly name: string }>`SELECT kv.name FROM kine AS kv
      JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv WHERE mkv.name >= ${prefix} AND mkv.name < ${pastPrefix(prefix)} GROUP BY mkv.name) AS maxkv
      ON maxkv.id = kv.id
      WHERE kv.deleted = 0
      ORDER BY kv.name`;
    return rows.map((row) => row.name);
  });

/**
 * The keys that begin with `prefix`, each with its latest revision, no value read: the live ones, or with `deleted` every key a row of
 * which compaction has left, so a record removed is counted at the revision that removed it.
 * @param prefix The prefix of the keys.
 * @param deleted Whether a key whose latest row deletes it is counted.
 */
const revisionsUnder = (prefix: string, deleted = false) =>
  Effect.gen(function* () {
    yield* kineOnly(prefix);
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<{ readonly name: string; readonly id: number }>`SELECT kv.name, kv.id FROM kine AS kv
      JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv WHERE mkv.name >= ${prefix} AND mkv.name < ${pastPrefix(prefix)} GROUP BY mkv.name) AS maxkv
      ON maxkv.id = kv.id
      WHERE kv.deleted = 0 OR ${deleted ? 1 : 0} = 1`;
    return new Map(rows.map((row) => [row.name, row.id]));
  });

/**
 * The value each key under `prefix` that changed after `revision` held as of it: its latest row at or before `revision`, left out where
 * that row deletes it or the key had none, so a key made after `revision` is no entry. A row stays until compaction, as Kine keeps it.
 * @param revision The revision the values are read as of.
 * @param prefix The prefix of the keys.
 */
const valuesBefore = (revision: number, prefix: string) =>
  Effect.gen(function* () {
    yield* kineOnly(prefix);
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<{
      readonly name: string;
      readonly deleted: number;
      readonly value: Row['value'];
    }>`SELECT kv.name, kv.deleted, kv.value FROM kine AS kv
      JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv WHERE mkv.id <= ${revision} AND mkv.name >= ${prefix} AND mkv.name < ${pastPrefix(prefix)} GROUP BY mkv.name) AS maxkv
      ON maxkv.id = kv.id
      WHERE kv.name IN (SELECT ckv.name FROM kine AS ckv WHERE ckv.id > ${revision} AND ckv.name >= ${prefix} AND ckv.name < ${pastPrefix(prefix)})`;
    return new Map(rows.filter((row) => row.deleted === 0).map((row) => [row.name, textOf(row.value)]));
  });

/** The connection's journal mode and synchronous level, as SQLite says them. */
const settingsNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const [journal] = yield* sql<{ journal_mode: string }>`PRAGMA journal_mode`;
  const [synchronous] = yield* sql<{ synchronous: number }>`PRAGMA synchronous`;
  return { journal: journal?.journal_mode ?? '', synchronous: synchronous?.synchronous ?? -1 };
});

/** The live records whose key begins with `prefix`, by key, each its latest row that deletes nothing. */
const liveUnder = (prefix: string) =>
  Effect.gen(function* () {
    yield* kineOnly(prefix);
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<Row>`SELECT kv.id, kv.name, kv.deleted, kv.create_revision, kv.value FROM kine AS kv
      JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv WHERE mkv.name >= ${prefix} AND mkv.name < ${pastPrefix(prefix)} GROUP BY mkv.name) AS maxkv
      ON maxkv.id = kv.id
      WHERE kv.deleted = 0`;
    return rows.map(recordOf).sort(byKey);
  });

/**
 * The compaction of the rows in `(from, to]`: Kine's rows they supersede and each tombstone among them deleted, and the text each row
 * that is left kept of the value it replaced (`old_value`, which nothing reads) emptied, so a record rewritten smaller gives back what
 * its first version took; the change log's rows up to `to` deleted; and `to` kept as the revision compacted up to.
 */
const compactRange = (from: number, to: number) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DELETE FROM kine AS kv
WHERE kv.id IN (
	SELECT kp.prev_revision AS id
	FROM kine AS kp
	WHERE
		kp.prev_revision != 0 AND
		kp.id > ${from} AND
		kp.id <= ${to}
	UNION ALL
	SELECT kd.id AS id
	FROM kine AS kd
	WHERE
		kd.deleted != 0 AND
		kd.id > ${from} AND
		kd.id <= ${to}
)`;
    yield* sql`UPDATE kine SET old_value = '' WHERE id > ${from} AND id <= ${to} AND old_value != ''`;
    yield* sql`DELETE FROM changes WHERE revision <= ${to}`;
    yield* sql`UPDATE store_revision SET compacted = ${to}`;
  });

/**
 * The Migrator's loader: the code's migrations, once `schemaDue` lets the file be opened. Run inside the Migrator's transaction, it reads
 * the highest migration the file recorded and fails the Migrator's own `MigrationError` (`BadState`) where a newer release wrote it.
 */
const loader = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{ id: number | null }>`SELECT MAX(migration_id) AS id FROM effect_sql_migrations`.pipe(Effect.orDie);
  const due = schemaDue(rows[0]?.id ?? 0, KEYSPACE_SCHEMA);
  if ('refused' in due)
    return yield* new SqliteMigrator.MigrationError({
      kind: 'BadState',
      message: `the keyspace was written by a newer release of nemia (its migration ${rows[0]?.id ?? 0}, where this one knows ${KEYSPACE_SCHEMA})`,
    });
  return yield* SqliteMigrator.fromRecord(KEYSPACE_MIGRATIONS);
});

/** Where a kind's watch starts and what it replays, read in the transaction the caller is in: see `Keyspace.sinceKind`. */
const kindSince = (
  revision: number,
  sources: { readonly prefixes: readonly string[]; readonly tables: readonly TableName[] },
  startOf: (
    from: number,
    compacted: number,
    movedAt: number,
    head: number,
  ) => { readonly replayAfter: number } | { readonly refused: 'gone' | 'ahead' },
) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const head = yield* headNow;
    const moved = yield* sql.unsafe<{ revision: number }>(
      `SELECT MAX(revision) AS revision FROM kind_moves WHERE kind IN (${['', ...sources.tables].map(() => '?').join(', ')})`,
      ['', ...sources.tables],
    );
    const start = startOf(revision, yield* compactedNow, moved[0]?.revision ?? 0, head);
    if ('refused' in start) return { refused: start.refused } satisfies SinceKind;
    const changes: (KeyChange & { readonly prefix: string })[] = [];
    for (const prefix of sources.prefixes) {
      yield* kineOnly(prefix);
      const rows = yield* sql<Row>`SELECT id, name, deleted, create_revision, value FROM kine
                WHERE id > ${start.replayAfter} AND name >= ${prefix} AND name < ${pastPrefix(prefix)} ORDER BY id`;
      for (const row of rows) changes.push({ ...recordOf(row), deleted: row.deleted !== 0, prefix });
    }
    const tableChanges: TableChange[] = [];
    if (sources.tables.length > 0) {
      const logged = yield* sql.unsafe<{
        kind: TableName;
        namespace: string;
        name: string;
        revision: number;
        created_revision: number;
        deleted: number;
        was: string | null;
      }>(
        `SELECT kind, namespace, name, revision, created_revision, deleted, was FROM changes
                  WHERE revision > ? AND kind IN (${sources.tables.map(() => '?').join(', ')}) ORDER BY revision`,
        [start.replayAfter, ...sources.tables],
      );
      for (const row of logged)
        tableChanges.push({
          table: row.kind,
          namespace: row.namespace,
          name: row.name,
          revision: row.revision,
          createRevision: row.created_revision,
          deleted: row.deleted !== 0,
          was: row.was,
        });
    }
    return { changes, tableChanges, head } satisfies SinceKind;
  });

/** The highest revision of the row of `table` at (`namespace`, `name`), live or in the change log, 0 where neither holds it. */
const revisionOfRow = (table: TableName, namespace: string, name: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const live = yield* sql.unsafe<{ revision: number }>(`SELECT revision FROM ${table} WHERE namespace = ? AND name = ?`, [
      namespace,
      name,
    ]);
    const logged = yield* sql<{ revision: number | null }>`SELECT MAX(revision) AS revision FROM changes
            WHERE kind = ${table} AND namespace = ${namespace} AND name = ${name}`;
    return Math.max(live[0]?.revision ?? 0, logged[0]?.revision ?? 0);
  });

/** The revision of each row of `table`, by `<namespace>/<name>`: the live rows, and the deleted ones the change log still holds. */
const revisionsOfTable = (table: TableName) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const live = yield* sql.unsafe<{ namespace: string; name: string; revision: number }>(`SELECT namespace, name, revision FROM ${table}`);
    const logged = yield* sql<{ namespace: string; name: string; revision: number }>`SELECT namespace, name, MAX(revision) AS revision
            FROM changes WHERE kind = ${table} GROUP BY namespace, name`;
    const held = new Map<string, number>();
    for (const row of [...logged, ...live]) {
      const id = `${row.namespace}/${row.name}`;
      held.set(id, Math.max(held.get(id) ?? 0, row.revision));
    }
    return held;
  });

/** A table write's refusal as the keyspace's. */
const keyRefusedOf = (table: TableName, refused: TableRefused) =>
  new KeyRefused({
    refusal: refused.refusal,
    key: tableKeyOf(table, refused.namespace, refused.name),
    at: refused.at,
    pointer: refused.pointer,
  });

/** The rows' reads and writes of a client: SQL text with `?` parameters, a `SqlError` a defect. */
const rowsOver = (client: Context.Context<SqlClient.SqlClient>) =>
  ({
    all: (text, params = []) =>
      Effect.orDie(
        Effect.provide(
          Effect.flatMap(SqlClient.SqlClient, (sql) => sql.unsafe(text, params)),
          client,
        ),
      ),
    run: (text, params = []) =>
      Effect.orDie(
        Effect.provide(
          Effect.flatMap(SqlClient.SqlClient, (sql) => Effect.asVoid(sql.unsafe(text, params))),
          client,
        ),
      ),
  }) satisfies KeyRows;

/** An effect whose `SqlError` is a defect: what a write may fail with is its refusal alone. */
const refusing = <A>(effect: Effect.Effect<A, KeyRefused | SqlError.SqlError>) =>
  Effect.catchTag(effect, 'SqlError', (err) => Effect.die(err));

/**
 * The reads and writes of one transaction body (`Keyspace.within`) over `client`, each key a write of it made noted in `wrote`.
 * @param client The opened client the body's reads and writes run on.
 * @param wrote Where each key the body wrote is noted, once its write succeeded.
 */
const txnOf = (client: Context.Context<SqlClient.SqlClient>, wrote: string[]) => {
  const put: KeyTxn['put'] = (table, write) =>
    refusing(
      Effect.provide(
        tableWrite(table, write, RECORD_CEILING).pipe(
          Effect.catchTag('TableRefused', (refused) => Effect.fail(keyRefusedOf(table, refused))),
          Effect.tap(() => Effect.sync(() => void wrote.push(write.published ?? tableKeyOf(table, write.namespace, write.name)))),
        ),
        client,
      ),
    );
  return {
    rows: rowsOver(client),
    head: Effect.orDie(Effect.provide(headNow, client)),
    put,
    docGet: (key) => Effect.orDie(Effect.provide(docRecordAt(key), client)),
    docList: (table, under) => Effect.orDie(Effect.provide(docRecordsOf(table, under), client)),
    docWrite: (key, write) => docWritten(put, key, write),
    get: (key) =>
      Effect.orDie(Effect.map(latestRow(key), (row) => (row === undefined || row.deleted !== 0 ? undefined : recordOf(row)))).pipe(
        Effect.provide(client),
      ),
    list: (prefix) => Effect.orDie(Effect.provide(liveUnder(prefix), client)),
    write: (key, write) =>
      refusing(Effect.provide(writeOne(key, write), client).pipe(Effect.tap(() => Effect.sync(() => void wrote.push(key))))),
  } satisfies KeyTxn;
};

/**
 * A doc table's row written as `put` writes it, named by its key: its text is the row's `doc`. Dies where the key names no other row.
 * @param put The transaction's `put`.
 * @param key The key of the row.
 * @param write The write: its verb, the revision the writer read and the text.
 */
const docWritten = (put: KeyTxn['put'], key: string, write: KeyWriteOf) => {
  const at = tableRowOf(key);
  if (at === undefined || at.namespace !== '' || !isDocTable(at.table))
    return Effect.die(new Error(`${key} is no row of a doc table: write it through its own door.`));
  const text = write.verb === 'delete' ? '' : write.value;
  return Effect.map(
    put(at.table, { verb: write.verb, namespace: '', name: at.name, expected: write.expected, columns: { doc: text }, files: [] }),
    (done) => ({ key, value: text, revision: done.revision, createRevision: done.createRevision }) satisfies DocRecord,
  );
};

/** The file's content copied to `file` (`VACUUM INTO`), answering false where `file` is already there. */
const copiedTo = (client: Context.Context<SqlClient.SqlClient>, file: string) =>
  Effect.suspend(() =>
    fs.existsSync(file)
      ? Effect.succeed(false)
      : Effect.provide(
          Effect.flatMap(SqlClient.SqlClient, (sql) => sql`VACUUM INTO ${file}`),
          client,
        ).pipe(
          Effect.as(true),
          Effect.catchTag('SqlError', (err) =>
            fs.existsSync(file)
              ? Effect.succeed(false)
              : Effect.die(new Error(`The keyspace could not be copied to ${file}: ${err.message}`)),
          ),
        ),
  );

/** The file rebuilt in place (`VACUUM`), answering false where it cannot be now (another process holds it). */
const shrunkOver = (client: Context.Context<SqlClient.SqlClient>) =>
  Effect.provide(
    Effect.flatMap(SqlClient.SqlClient, (sql) => sql`VACUUM`),
    client,
  ).pipe(
    Effect.as(true),
    Effect.catchTag('SqlError', (err) =>
      Effect.as(
        Effect.logWarning(
          `The keyspace's file was not rebuilt: ${err.message}. A lock another process holds clears by itself and the next sweep asks again; free disk space as large as the file (\`db/state.db\`) if the disk is full, or restore \`db/state.db.before-steps\` if the file is corrupt.`,
        ),
        false,
      ),
    ),
  );

/** An effect run in a transaction of `client`. */
const inTxnOver =
  (client: Context.Context<SqlClient.SqlClient>) =>
  <A, E>(effect: Effect.Effect<A, E, SqlClient.SqlClient>) =>
    Effect.provide(
      Effect.flatMap(SqlClient.SqlClient, (sql) => sql.withTransaction(effect)),
      client,
    );

/**
 * The keyspace's reads and write of the doc tables over `client`: a row by its key, a table's rows (a range of its primary key where
 * a prefix is given) with the head they were read at, and a row written in a transaction of its own and published once committed.
 * @param client The opened client.
 */
const docsOver = (client: Context.Context<SqlClient.SqlClient>) => {
  const inTxn = inTxnOver(client);
  const read = <A>(effect: Effect.Effect<A, SqlError.SqlError, SqlClient.SqlClient>) =>
    Effect.withTracerEnabled(Effect.orDie(Effect.provide(effect, client)), false);
  return {
    docGet: (key) => read(docRecordAt(key)),
    docList: (table, under) =>
      Effect.withTracerEnabled(Effect.orDie(inTxn(Effect.all({ records: docRecordsOf(table, under), revision: headNow }))), false),
    docWrite: (key, write) =>
      refusing(
        Effect.tap(inTxn(docWritten(txnOf(client, []).put, key, write)), (record) =>
          Effect.andThen(read(headNow), writesPublished([record.key])),
        ),
      ),
  } satisfies Pick<Keyspace, 'docGet' | 'docList' | 'docWrite'>;
};

/**
 * The keyspace over a client already opened and migrated. A read makes no span, as a file read made none: a list that reads a record per
 * run keeps its trace bounded whatever the number of runs; a write is traced. A write reads the head once it has committed, so the WAL's
 * read mark stands at its commit and a read after it, in any process, leaves the store's files as they were: a preview writes nothing.
 * Once a write has committed, the keys it wrote are published to the process's hub (`StoreWrites`, `pace/pace.store.ts`), which wakes the
 * daemon's loops: a write, a transaction and a body each publish the keys they wrote, and one that is refused or rolled back none.
 */
function keyspaceOver(client: Context.Context<SqlClient.SqlClient>) {
  const inTxn = inTxnOver(client);
  const read = <A>(effect: Effect.Effect<A, SqlError.SqlError, SqlClient.SqlClient>) =>
    Effect.withTracerEnabled(Effect.orDie(Effect.provide(effect, client)), false);
  const committed = <A, E, R>(effect: Effect.Effect<A, E, R>, wrote: (answered: A) => readonly string[]) =>
    Effect.tap(effect, (answered) => Effect.andThen(read(headNow), writesPublished(wrote(answered))));
  return {
    head: read(headNow),
    get: (key) => read(Effect.map(latestRow(key), (row) => (row === undefined || row.deleted !== 0 ? undefined : recordOf(row)))),
    list: (prefix) => Effect.withTracerEnabled(Effect.orDie(inTxn(Effect.all({ records: liveUnder(prefix), revision: headNow }))), false),
    keys: (prefix) => read(keysUnder(prefix)),
    ...docsOver(client),
    revisions: (prefix) => read(revisionsUnder(prefix)),
    touched: (prefix) => read(revisionsUnder(prefix, true)),
    write: (key, write) => refusing(committed(inTxn(writeOne(key, write)), (record) => [record.key])),
    txn: (writes) =>
      refusing(
        committed(inTxn(Effect.forEach(writes, ([key, write]) => writeOne(key, write))), (records) => records.map((record) => record.key)),
      ),
    within: (body) =>
      Effect.suspend(() => {
        const wrote: string[] = [];
        return Effect.flatMap(SqlClient.SqlClient, (sql) => sql.withTransaction(body(txnOf(client, wrote)))).pipe(
          Effect.provide(client),
          (committing) => committed(committing, () => wrote),
          Effect.catchTag('SqlError', (err) => Effect.die(err)),
        );
      }),
    since: (revision, prefix) =>
      Effect.orDie(
        inTxn(
          Effect.gen(function* () {
            const sql = yield* SqlClient.SqlClient;
            yield* kineOnly(prefix);
            const head = yield* headNow;
            const start = watchStart(revision, yield* compactedNow, head);
            if ('refused' in start) return { refused: start.refused } satisfies Since;
            const rows = yield* sql<Row>`SELECT id, name, deleted, create_revision, value FROM kine
            WHERE id > ${start.replayAfter} AND name >= ${prefix} AND name < ${pastPrefix(prefix)} ORDER BY id`;
            return { changes: rows.map((row) => ({ ...recordOf(row), deleted: row.deleted !== 0 })), head } satisfies Since;
          }),
        ),
      ),
    sinceKind: (revision, sources, startOf) => Effect.orDie(inTxn(kindSince(revision, sources, startOf))),
    tableRevisions: (table) => read(revisionsOfTable(table)),
    tableRevision: (table, namespace, name) => read(revisionOfRow(table, namespace, name)),
    rows: { all: (text, params) => Effect.withTracerEnabled(rowsOver(client).all(text, params), false) },
    before: (revision, prefix) => read(valuesBefore(revision, prefix)),
    compact: (windowMs, now) =>
      Effect.orDie(
        inTxn(
          Effect.gen(function* () {
            const sql = yield* SqlClient.SqlClient;
            const head = yield* headNow;
            const compacted = yield* compactedNow;
            const [seen] = yield* sql<{
              head: number;
              at: number;
            }>`SELECT head, at FROM sweeps WHERE at <= ${now - windowMs} ORDER BY at DESC, head DESC LIMIT 1`;
            const to = compactTo(head, compacted, seen?.head ?? 0);
            if (to > compacted) yield* compactRange(compacted, to);
            yield* sql`INSERT INTO sweeps (head, at) VALUES (${head}, ${now})`;
            if (seen !== undefined) yield* sql`DELETE FROM sweeps WHERE at < ${seen.at}`;
            return to;
          }),
        ),
      ),
    compacted: read(compactedNow),
    copyTo: (file) => copiedTo(client, file),
    shrink: shrunkOver(client),
    settings: read(settingsNow),
  } satisfies Keyspace;
}

/**
 * Opens `file`, sets its pragmas and migrates it, into `scope`; refused `Invalid` where a newer release wrote it. Its folder and file are
 * made its owner's alone (`db/` 0700, `state.db` 0600), as a token's record was, whether it makes them or an older release made them at
 * the umask's modes.
 */
const opened = (file: string, scope: Scope.Scope) =>
  Effect.gen(function* () {
    if (file !== ':memory:') {
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      if (!fs.existsSync(file)) fs.closeSync(fs.openSync(file, 'a', 0o600));
      for (const [at, mode] of [
        [path.dirname(file), 0o700],
        [file, 0o600],
      ] as const)
        if ((fs.statSync(at).mode & 0o777) !== mode) fs.chmodSync(at, mode);
    }
    const client = yield* Layer.buildWithScope(SqliteClient.layer({ filename: file, busyTimeout: Duration.seconds(30) }), scope);
    yield* Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`PRAGMA synchronous = FULL`;
      yield* sql`PRAGMA foreign_keys = ON`;
      yield* SqliteMigrator.run({ loader });
    }).pipe(Effect.provide(client));
    return client;
  }).pipe(
    Effect.catchTag('MigrationError', (err) =>
      err.kind === 'BadState'
        ? Effect.fail(
            new Invalid({
              message: `${file}: ${err.message}. Nothing was read or written: upgrade this machine's nemia (nemia upgrade) and run it again.`,
            }),
          )
        : Effect.die(err),
    ),
    Effect.catchTag('SqlError', (err) => Effect.die(err)),
  );

/**
 * A keyspace of `file` with a client of its own, opened, set and migrated into `scope` and closed with it: what another process opening
 * the file is, beside the one `keyspaceAt` keeps. Refused `Invalid` where a newer release of nemia wrote the file.
 * @param file The SQLite file, created with its folder where none is, or `:memory:`.
 * @param scope The scope the client lives in.
 */
export const keyspaceIn = (file: string, scope: Scope.Scope) => Effect.map(opened(file, scope), keyspaceOver);

/** The scope every keyspace's client lives in: the process's, never closed. */
const PROCESS_SCOPE = Scope.makeUnsafe();

/** The keyspaces opened in this process, by file: one client each, kept once it opened. */
const OPENED = new Map<string, Keyspace>();

/** One open at a time, so two fibers asking for one file share its client. */
const OPENING = Semaphore.makeUnsafe(1);

/**
 * The keyspace of the SQLite file `file`, opened once per process and kept; `:memory:` opens a fresh database each time. Refused
 * `Invalid` where a newer release of nemia wrote the file, which is left as it is.
 * @param file The SQLite file, created with its folder where none is, or `:memory:`.
 */
export const keyspaceAt = (file: string) =>
  file === ':memory:'
    ? Effect.map(opened(file, PROCESS_SCOPE), keyspaceOver)
    : OPENING.withPermits(1)(
        Effect.suspend(() => {
          const kept = OPENED.get(file);
          if (kept !== undefined) return Effect.succeed(kept);
          return Effect.map(opened(file, PROCESS_SCOPE), (client) => {
            const keyspace = keyspaceOver(client);
            OPENED.set(file, keyspace);
            return keyspace;
          });
        }),
      );

/**
 * The keyspace's file in the store `home`.
 * @param home The store's root folder.
 */
export const keyspaceFile = (home: string) => path.join(home, 'db', 'state.db');

/**
 * A keyspace in memory of its own, opened when it is first asked and kept: what a door's memory stand-in holds its records in, so the
 * stand-in is the door's own code over a keyspace no file holds.
 */
export function memoryKeyspace() {
  let held: Keyspace | undefined;
  return Effect.suspend(() =>
    held === undefined
      ? Effect.map(keyspaceAt(':memory:'), (keyspace) => {
          held ??= keyspace;
          return held;
        })
      : Effect.succeed(held),
  ) satisfies Effect.Effect<Keyspace, Invalid>;
}
