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
 * The table changes over releases by Effect's Migrator, its migrations `KEYSPACE_MIGRATIONS`: a change of the table is a migration
 * appended there. The Migrator applies what a file lacks and skips a file a newer release wrote; the loader refuses that file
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

/** Kine's name of the row that holds the revision the store has compacted up to, in its `prev_revision`. */
const COMPACT_KEY = 'compact_rev_key';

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

/** The reads and writes of one transaction (`Keyspace.within`): the store's own, opening no transaction of their own. */
export type KeyTxn = {
  readonly get: (key: string) => Effect.Effect<KeyRecord | undefined>;
  readonly list: (prefix: string) => Effect.Effect<readonly KeyRecord[]>;
  readonly write: (key: string, write: KeyWriteOf) => Effect.Effect<KeyRecord, KeyRefused>;
};

/** The keyspace of one file, each method an Effect; `settings` its connection's journal mode and synchronous level, as SQLite says. */
export type Keyspace = {
  readonly head: Effect.Effect<number>;
  readonly get: (key: string) => Effect.Effect<KeyRecord | undefined>;
  readonly list: (prefix: string) => Effect.Effect<{ readonly records: readonly KeyRecord[]; readonly revision: number }>;
  readonly keys: (prefix: string) => Effect.Effect<readonly string[]>;
  readonly revisions: (prefix: string) => Effect.Effect<ReadonlyMap<string, number>>;
  readonly touched: (prefix: string) => Effect.Effect<ReadonlyMap<string, number>>;
  readonly write: (key: string, write: KeyWriteOf) => Effect.Effect<KeyRecord, KeyRefused>;
  readonly txn: (writes: readonly (readonly [key: string, write: KeyWriteOf])[]) => Effect.Effect<readonly KeyRecord[], KeyRefused>;
  readonly within: <A, E>(body: (tx: KeyTxn) => Effect.Effect<A, E>) => Effect.Effect<A, E | KeyRefused>;
  readonly since: (revision: number, prefix: string) => Effect.Effect<Since>;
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

/** The first string after every string `prefix` begins: its last character moved one up, the upper end of a range of names. */
const pastPrefix = (prefix: string) => `${prefix.slice(0, -1)}${String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1)}`;

/** The highest revision the store has given, deleted rows included: AUTOINCREMENT's sequence, 0 for a new file. */
const headNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{ seq: number }>`SELECT seq FROM sqlite_sequence WHERE name = 'kine'`;
  return rows[0]?.seq ?? 0;
});

/** The revision the store has compacted up to: the `prev_revision` of Kine's compact row, 0 where none was written. */
const compactedNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{ prev_revision: number }>`SELECT prev_revision FROM kine WHERE name = ${COMPACT_KEY}`;
  return rows[0]?.prev_revision ?? 0;
});

/** The latest row of `key`, its tombstone included, or undefined where the store holds none. */
const latestRow = (key: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<Row>`SELECT id, name, deleted, create_revision, value FROM kine WHERE name = ${key} ORDER BY id DESC LIMIT 1`;
    return rows[0];
  });

/** The keys among `targets` the store holds no live record of, each once, in the order given. */
const notLive = (targets: readonly string[]) =>
  Effect.gen(function* () {
    const missing: string[] = [];
    for (const target of new Set(targets)) {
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
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<Row>`SELECT kv.id, kv.name, kv.deleted, kv.create_revision, kv.value FROM kine AS kv
      JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv WHERE mkv.name >= ${prefix} AND mkv.name < ${pastPrefix(prefix)} GROUP BY mkv.name) AS maxkv
      ON maxkv.id = kv.id
      WHERE kv.deleted = 0`;
    return rows.map(recordOf).sort(byKey);
  });

/**
 * Kine's compaction of the rows in `(from, to]`: each row they supersede and each tombstone among them deleted, and the text each row
 * that is left kept of the value it replaced (`old_value`, which nothing reads) emptied, so a record rewritten smaller gives back what
 * its first version took.
 */
const compactRange = (from: number, to: number) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DELETE FROM kine AS kv
WHERE kv.id IN (
	SELECT kp.prev_revision AS id
	FROM kine AS kp
	WHERE
		kp.name != 'compact_rev_key' AND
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
    const held = yield* sql`SELECT 1 FROM kine WHERE name = ${COMPACT_KEY}`;
    if (held.length === 0)
      yield* sql`INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value)
        VALUES (0, ${COMPACT_KEY}, 0, 0, 0, ${to}, 0, '', '')`;
    else yield* sql`UPDATE kine SET prev_revision = ${to} WHERE name = ${COMPACT_KEY}`;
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

/** An effect whose `SqlError` is a defect: what a write may fail with is its refusal alone. */
const refusing = <A>(effect: Effect.Effect<A, KeyRefused | SqlError.SqlError>) =>
  Effect.catchTag(effect, 'SqlError', (err) => Effect.die(err));

/**
 * The reads and writes of one transaction body (`Keyspace.within`) over `client`, each key a write of it made noted in `wrote`.
 * @param client The opened client the body's reads and writes run on.
 * @param wrote Where each key the body wrote is noted, once its write succeeded.
 */
const txnOf = (client: Context.Context<SqlClient.SqlClient>, wrote: string[]) =>
  ({
    get: (key) =>
      Effect.orDie(Effect.map(latestRow(key), (row) => (row === undefined || row.deleted !== 0 ? undefined : recordOf(row)))).pipe(
        Effect.provide(client),
      ),
    list: (prefix) => Effect.orDie(Effect.provide(liveUnder(prefix), client)),
    write: (key, write) =>
      refusing(Effect.provide(writeOne(key, write), client).pipe(Effect.tap(() => Effect.sync(() => void wrote.push(key))))),
  }) satisfies KeyTxn;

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

/**
 * The keyspace over a client already opened and migrated. A read makes no span, as a file read made none: a list that reads a record per
 * run keeps its trace bounded whatever the number of runs; a write is traced. A write reads the head once it has committed, so the WAL's
 * read mark stands at its commit and a read after it, in any process, leaves the store's files as they were: a preview writes nothing.
 * Once a write has committed, the keys it wrote are published to the process's hub (`StoreWrites`, `pace/pace.store.ts`), which wakes the
 * daemon's loops: a write, a transaction and a body each publish the keys they wrote, and one that is refused or rolled back none.
 */
function keyspaceOver(client: Context.Context<SqlClient.SqlClient>) {
  const inTxn = <A, E>(effect: Effect.Effect<A, E, SqlClient.SqlClient>) =>
    Effect.provide(
      Effect.flatMap(SqlClient.SqlClient, (sql) => sql.withTransaction(effect)),
      client,
    );
  const read = <A>(effect: Effect.Effect<A, SqlError.SqlError, SqlClient.SqlClient>) =>
    Effect.withTracerEnabled(Effect.orDie(Effect.provide(effect, client)), false);
  const committed = <A, E, R>(effect: Effect.Effect<A, E, R>, wrote: (answered: A) => readonly string[]) =>
    Effect.tap(effect, (answered) => Effect.andThen(read(headNow), writesPublished(wrote(answered))));
  return {
    head: read(headNow),
    get: (key) => read(Effect.map(latestRow(key), (row) => (row === undefined || row.deleted !== 0 ? undefined : recordOf(row)))),
    list: (prefix) => Effect.withTracerEnabled(Effect.orDie(inTxn(Effect.all({ records: liveUnder(prefix), revision: headNow }))), false),
    keys: (prefix) => read(keysUnder(prefix)),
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
            const head = yield* headNow;
            const start = watchStart(revision, yield* compactedNow, head);
            if ('refused' in start) return { refused: start.refused } satisfies Since;
            const rows = yield* sql<Row>`SELECT id, name, deleted, create_revision, value FROM kine
            WHERE id > ${start.replayAfter} AND name >= ${prefix} AND name < ${pastPrefix(prefix)} ORDER BY id`;
            return { changes: rows.map((row) => ({ ...recordOf(row), deleted: row.deleted !== 0 })), head } satisfies Since;
          }),
        ),
      ),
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
            }>`SELECT head, at FROM kine_sweeps WHERE at <= ${now - windowMs} ORDER BY at DESC, head DESC LIMIT 1`;
            const to = compactTo(head, compacted, seen?.head ?? 0);
            if (to > compacted) yield* compactRange(compacted, to);
            yield* sql`INSERT INTO kine_sweeps (head, at) VALUES (${head}, ${now})`;
            if (seen !== undefined) yield* sql`DELETE FROM kine_sweeps WHERE at < ${seen.at}`;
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
