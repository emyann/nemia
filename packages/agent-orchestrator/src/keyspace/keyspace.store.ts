/**
 * The keyspace: the orchestrator's store of records, one SQLite file (`<store>/db/state.db`), opened through Effect's SQL client
 * (`@effect/sql-sqlite-node`, over `node:sqlite`): a table for each kind (`tables.store.ts`: `files`, `proposals`, `runs`, `card_claims`,
 * `run_forgetting`, `cards`, `card_tries`, `subscriptions`, `deliveries`, `catalogs`, the factories' and the frozen store's doc tables, the
 * access control's and more, with the rows that hang from them: `proposal_objects`, `card_files`, `run_frozen` and
 * `binding_subjects`), each row
 * written by one shared write in the transaction of the keyspace (`BEGIN IMMEDIATE`) and decided by `keyspaceWrite` (`keyspace.ts`,
 * proved by
 * `contracts/keyspace.contract.ts`), so the check and the write are one step; a transaction of several writes decides each against the
 * head the one before it left, and is rolled back whole on the first refusal. The file is in write-ahead-log mode with
 * `synchronous=FULL`, so a write that was answered is on disk, and waits 30 s for another process's lock.
 *
 * One revision counter serves every table (`store_revision`: the head, which every write moves, and the revision compacted up to), and
 * every write adds a row to the change log (`changes`), which a watch of a kind replays (`sinceKind`); `watchStart` says where it
 * starts and a watch from before the revision compacted up to is refused `gone`. The heads of the sweeps are in `sweeps`. Beside them the
 * file holds the workflow feed (`feed`, `feed_folded` and `feed_imports`: the Feed door's, `src/feed/feed.store.ts`) and the runtime's
 * tasks (`tasks`,
 * `task_events`: `src/task-events/task-events.store.ts`; `task_packs` and `packed_tasks`, the journals packed:
 * `src/task-events/packs.store.ts`) and the long-lived sessions' attempts (`session_attempts`, the
 * stats': `src/stats/rows.store.ts`) and how long each factory was idle (`activity_spans`, the stats' too:
 * `src/stats/idle-rows.store.ts`) and what the daemon keeps for itself (`standing_places` and `standing_read`, where the branches stood:
 * `src/standing/standing.store.ts`; `passes`, the recent passes, and `pass_cost`, the last one's cost: `src/meter/passes.store.ts`;
 * `pass_ceilings`, what it ran with: `src/daemon/ceilings.store.ts`; `schedule_tries`, each schedule's last try:
 * `src/factory/schedule/schedule.store.ts`; `program_tasks`, the programs' tasks: `src/program/record.store.ts`) and the chats with
 * long-lived agents (`chat_lines` and `chat_reads`: `src/chat/chat.store.ts`), which are no kind and move no revision.
 *
 * A row that names a File (a larger thing than a row holds) or a frozen record keeps the name in a row of its own (`card_files`,
 * `run_frozen`, a proposal's columns); each write's pointers are judged by `pointersHold` once `keyspaceWrite` decided it, in the same
 * transaction, so a row never names what is not there, and what a live row names is never deleted (`KeyRefused`, `dangling` and
 * `referenced`, naming the row at fault in `pointer`), with SQL's foreign keys behind it.
 *
 * The tables change over releases by Effect's Migrator, its migrations `KEYSPACE_MIGRATIONS` (`schema.store.ts`): a change of a table is a
 * migration appended there, after which `docs/database.md` is written again by `node
 * packages/agent-orchestrator/test/database-schema.ts`. The
 * Migrator applies what a file lacks; the loader refuses a file a newer release wrote or one older than the migrations upgrade from
 * (`schemaDue`), inside the Migrator's own transaction, and the open is refused `Invalid`, naming the command to type, the file untouched.
 * The file gives back the space deleted rows left only when it is rebuilt (`shrink`, SQLite's `VACUUM`), which the daemon's compaction
 * asks when `shrinkDue` says so, from `space`.
 *
 * The write-ahead log is held near its checkpoint's size. SQLite never shrinks the log by itself: a checkpoint starts it over from its
 * beginning, and the file stays as large as the largest transaction since the last connection closed. A rebuild is such a transaction,
 * the whole file written to the log at once, as a large delete or a migration is; that is how a file of 371 MB came to keep a log of
 * 272 MB. So each connection sets `LOG_LIMIT` (`journal_size_limit`), to which SQLite cuts the log at the first write that starts it
 * over. A reader holding a transaction open still lets the log grow, until it ends.
 *
 * One client per file per process (`keyspaceAt`), kept until the process's command ends (`keyspacesClosed`); a failed open is not kept,
 * so the next asks again, and `:memory:` is a fresh database each time. A client brings SQLite's statistics up to date as it closes. A
 * `SqlError` is a defect: the program dies of it, as `fromThrow` treats any throw that is not a refusal.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SqliteClient, SqliteMigrator } from '@effect/sql-sqlite-node';
import { Context, Data, Duration, Effect, Exit, Layer, Scope, Semaphore } from 'effect';
import { SqlClient, SqlError } from 'effect/sql';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { Invalid, isRefusal } from '../refusal/refusal.ts';
import { StoreOpened } from './headers-moved.store.ts';
import { formerRecordsLeft, formerRefusal } from './former-records.store.ts';
import {
  FILES_IMPORTED,
  JOURNALS_IMPORTED,
  KEYSPACE_FLOOR,
  KEYSPACE_MIGRATIONS,
  KEYSPACE_SCHEMA,
  KineNotMoved,
  RUNS_CONVERTED,
} from './schema.store.ts';
import { unconvertedRefusal, unconvertedRuns } from './unconverted-runs.store.ts';
import {
  docRecordAt,
  docRecordsOf,
  tableWrite,
  type Cell,
  type DocRecord,
  type TableRefused,
  type TableRowAt,
  type TableWriteOf,
} from './tables.store.ts';
import { isDocTable, tableKeyOf, tableRowOf, type DocTable, type TableName } from './keyspace.ts';

export type { Cell, DocRecord } from './tables.store.ts';
export { tableKeyOf } from './keyspace.ts';
import { writesPublished } from '../pace/pace.store.ts';
import { compactTo, schemaDue, watchStart, type FileSpace, type PointerRefusal, type WriteRefusal, type WriteVerb } from './keyspace.ts';

/**
 * What the write-ahead log is cut back to, in bytes, once a checkpoint starts it over: 8 MiB, twice the 1,000 pages SQLite checkpoints at,
 * so a log of ordinary writes is never cut and written again, and what a rebuild or a large delete left is given back.
 */
export const LOG_LIMIT = 8 * 1024 * 1024;

/**
 * The page cache of a connection, in KiB: 32 MiB, taken only as pages are read. SQLite's own 2 MB has a daemon read the same pages again
 * and again, and no smaller size reads as little; a larger one reads less of a large store but gains little time, since the machine's
 * file cache answers these reads, and it is the daemon's memory (`tools/store-measure/baselines/log1.txt` holds the figures).
 */
export const CACHE_KIB = 32 * 1024;

/** The largest record the keyspace holds, in bytes: 1.5 MiB, etcd's limit. */
export const RECORD_CEILING = 1_572_864;

/**
 * A write of one doc table's row: its verb, the revision the writer read it at (null where it names none) and the row's text.
 */
export type KeyWriteOf = {
  readonly verb: WriteVerb;
  readonly expected: number | null;
  readonly value: string;
};

/**
 * A write the keyspace refused: why (`WriteRefusal`, or `PointerRefusal` for its pointers), the key, the revision the row is at (null
 * where it holds none), and the key at fault for a pointer's refusal (`pointer`: the File a `dangling` row names that is not there, or a
 * live row that names the row a `referenced` delete would delete), null for any other.
 */
export class KeyRefused extends Data.TaggedError('KeyRefused')<{
  readonly refusal: WriteRefusal | PointerRefusal;
  readonly key: string;
  readonly at: number | null;
  readonly pointer: string | null;
}> {}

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

/** A kind's watch answer: the change log's rows after the revision, or why not. */
type SinceKind = { readonly tableChanges: readonly TableChange[]; readonly head: number } | { readonly refused: 'gone' | 'ahead' };

/** The keyspace of one file, each method an Effect; `settings` its connection's settings, as SQLite says them. */
export type Keyspace = {
  readonly head: Effect.Effect<number>;
  /** The record of a doc table's row named by its key, undefined where none. */
  readonly docGet: (key: string) => Effect.Effect<DocRecord | undefined>;
  /** Every record of a doc table whose name begins with `under` (a range of its primary key), by key, and the head they were read at. */
  readonly docList: (
    table: DocTable,
    under?: string,
  ) => Effect.Effect<{ readonly records: readonly DocRecord[]; readonly revision: number }>;
  /** A doc table's row written as the text says, in a transaction of its own: refused `KeyRefused` as `keyspaceWrite` says. */
  readonly docWrite: (key: string, write: KeyWriteOf) => Effect.Effect<DocRecord, KeyRefused>;
  readonly within: <A, E>(body: (tx: KeyTxn) => Effect.Effect<A, E>) => Effect.Effect<A, E | KeyRefused>;
  /**
   * What a watch of a kind from `revision` replays, read in one transaction at one head: the change
   * log's rows of `tables`, where `watchStart` says it starts.
   */
  readonly sinceKind: (revision: number, sources: { readonly tables: readonly TableName[] }) => Effect.Effect<SinceKind>;
  /** The revision of each row of `table`, by `<namespace>/<name>`: the live rows, and the deleted ones the change log still holds. */
  readonly tableRevisions: (table: TableName) => Effect.Effect<ReadonlyMap<string, number>>;
  /** The highest revision of one row of `table`, live or in the change log (0 where neither holds it). */
  readonly tableRevision: (table: TableName, namespace: string, name: string) => Effect.Effect<number>;
  /** Reads of the rows of the tables, outside a transaction. */
  readonly rows: Pick<KeyRows, 'all'>;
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
  /** Whether an upgrade took out of the file text that must not stay in its free pages or its log, and neither was cleared yet. */
  readonly rebuildOwed: Effect.Effect<boolean>;
  /**
   * The file rebuilt and its log cut to nothing where an upgrade owes it (`rebuildOwed`): owed still, to be asked again, where SQLite
   * refused either, a lock held by another connection.
   */
  readonly rebuilt: Effect.Effect<void>;
  /** The file's size and the space its free pages hold, as SQLite says them now. */
  readonly space: Effect.Effect<FileSpace>;
  /** The journal mode, the synchronous level, the write-ahead log's limit in bytes and the page cache in KiB. */
  readonly settings: Effect.Effect<{
    readonly journal: string;
    readonly synchronous: number;
    readonly logLimit: number;
    readonly cacheKiB: number;
  }>;
};

/** The highest revision the store has given: `store_revision`'s head, 0 for a new file. */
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

/** The connection's settings, as SQLite says them: a page cache sized in KiB is said as a negative number. */
const settingsNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const [journal] = yield* sql<{ journal_mode: string }>`PRAGMA journal_mode`;
  const [synchronous] = yield* sql<{ synchronous: number }>`PRAGMA synchronous`;
  const [limit] = yield* sql<{ journal_size_limit: number }>`PRAGMA journal_size_limit`;
  const [cache] = yield* sql<{ cache_size: number }>`PRAGMA cache_size`;
  return {
    journal: journal?.journal_mode ?? '',
    synchronous: synchronous?.synchronous ?? -1,
    logLimit: limit?.journal_size_limit ?? -1,
    cacheKiB: -(cache?.cache_size ?? 0),
  };
});

/** The file's size and the space its free pages hold, in bytes, as SQLite says them: its pages, the free ones and the size of a page. */
const spaceNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const [pages] = yield* sql<{ page_count: number }>`PRAGMA page_count`;
  const [free] = yield* sql<{ freelist_count: number }>`PRAGMA freelist_count`;
  const [size] = yield* sql<{ page_size: number }>`PRAGMA page_size`;
  const bytes = size?.page_size ?? 0;
  return { size: (pages?.page_count ?? 0) * bytes, free: (free?.freelist_count ?? 0) * bytes } satisfies FileSpace;
});

/** The compaction of the change log up to `to`: its rows up to `to` deleted, and `to` kept as the revision compacted up to. */
const compactRange = (to: number) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`DELETE FROM changes WHERE revision <= ${to}`;
    yield* sql`UPDATE store_revision SET compacted = ${to}`;
  });

/**
 * What the store `home` is refused with where it still holds a record as a file (`formerRecordsLeft`), undefined where it holds none.
 * @param home The store's root folder.
 * @param file The last migration its database recorded, 0 where it has none.
 */
const formerRefused = (home: string, file: number) => {
  const left = formerRecordsLeft(home, file === 0 ? 'new' : file < FILES_IMPORTED ? 'unasked' : 'asked');
  if (left.length === 0) return undefined;
  return new Invalid({
    message: formerRefusal(left, file),
    details: { causes: left.slice(0, 32).map((one) => ({ reason: 'NotImported' as const, field: one.at })) },
  });
};

/**
 * What the store `home` is refused with where it still holds an unconverted run (`unconvertedRuns`), undefined where it holds none.
 * @param home The store's root folder.
 * @param file The last migration its database recorded.
 */
const unconvertedRefused = (home: string, file: number) =>
  Effect.map(unconvertedRuns(home), (ids) =>
    ids.length === 0
      ? undefined
      : new Invalid({
          message: unconvertedRefusal(ids, file),
          details: { causes: ids.slice(0, 32).map((id) => ({ reason: 'NotImported' as const, field: `runs/${id}` })) },
        }),
  );

/**
 * What the store `home` is refused with at its first open by this release, undefined where it opens: what it holds as files, then its
 * unconverted runs, each asked only of a database below the migration that says it was.
 * @param home The store's root folder.
 * @param file The last migration its database recorded, 0 where it has none, and so no run to ask of.
 */
const heldOfBefore = (home: string, file: number) =>
  Effect.gen(function* () {
    const files = file < JOURNALS_IMPORTED ? formerRefused(home, file) : undefined;
    if (files !== undefined || file === 0 || file >= RUNS_CONVERTED) return files;
    return yield* Effect.orDie(unconvertedRefused(home, file));
  });

/**
 * The Migrator's loader: the code's migrations, once `schemaDue` lets the file be opened. Run inside the Migrator's transaction, it reads
 * the highest migration the file recorded and fails the Migrator's own `MigrationError` (`BadState`) where a newer release wrote it or an
 * older one than the migrations upgrade from, naming what to type. A store that never opened with this release's migrations is asked once
 * whether it still holds records as files, or runs no release converted (`heldOfBefore`), before any migration runs, since two of them
 * change files.
 */
const loader = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{ id: number | null }>`SELECT MAX(migration_id) AS id FROM effect_sql_migrations`.pipe(Effect.orDie);
  const file = rows[0]?.id ?? 0;
  const due = schemaDue(file, KEYSPACE_SCHEMA, KEYSPACE_FLOOR);
  if ('refused' in due)
    return yield* new SqliteMigrator.MigrationError({
      kind: 'BadState',
      message:
        due.refused === 'newer'
          ? `the keyspace was written by a newer release of nemia (its migration ${file}, where this one knows ${KEYSPACE_SCHEMA}): upgrade this machine's nemia (\`nemia upgrade\`) and run it again`
          : `the keyspace was last opened by a release of nemia older than the one this one upgrades it from (its migration ${file}, where this one starts at ${KEYSPACE_FLOOR}): open the store once with the release before this one (\`nemia upgrade v1.72.0\`, then start the daemon), and upgrade again`,
    });
  const home = yield* StoreOpened;
  if (home !== undefined) {
    const refused = yield* heldOfBefore(home, file);
    if (refused !== undefined)
      return yield* new SqliteMigrator.MigrationError({ kind: 'Failed', message: refused.message, cause: refused });
  }
  return yield* SqliteMigrator.fromRecord(KEYSPACE_MIGRATIONS);
});

/** Where a kind's watch starts and what it replays, read in the transaction the caller is in: see `Keyspace.sinceKind`. */
const kindSince = (revision: number, sources: { readonly tables: readonly TableName[] }) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const head = yield* headNow;
    const start = watchStart(revision, yield* compactedNow, head);
    if ('refused' in start) return { refused: start.refused } satisfies SinceKind;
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
    return { tableChanges, head } satisfies SinceKind;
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
          `The keyspace's file was not rebuilt: ${err.message}. A lock another process holds clears by itself and the next sweep asks again; free disk space as large as the file (\`db/state.db\`) if the disk is full.`,
        ),
        false,
      ),
    ),
  );

/** Whether the file is owed a rebuild (`rebuild_owed`). */
const owedNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  return (yield* sql`SELECT 1 FROM rebuild_owed LIMIT 1`).length > 0;
});

/** How long the clearing of a file waits for another connection's lock before it leaves it to the next sweep, in milliseconds. */
const CLEARING_WAIT_MS = 1_000;

/**
 * The file rebuilt (`VACUUM`), then its write-ahead log copied into it and cut to nothing (`wal_checkpoint(TRUNCATE)`), where the file is
 * owed it: until both are done a page SQLite freed, or the log, still holds the bytes an upgrade took out. The row that says so goes only
 * then, so a rebuild refused, a checkpoint another connection's read held back or a kill between leaves it owed.
 */
const clearedOver = (client: Context.Context<SqlClient.SqlClient>) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    if (!(yield* owedNow)) return;
    const [was] = yield* sql<{ timeout: number }>`PRAGMA busy_timeout`;
    yield* sql.unsafe(`PRAGMA busy_timeout = ${CLEARING_WAIT_MS}`);
    yield* Effect.gen(function* () {
      if (!(yield* shrunkOver(client))) return;
      const [log] = yield* sql<{ busy: number }>`PRAGMA wal_checkpoint(TRUNCATE)`;
      if (log?.busy === 0) yield* sql`DELETE FROM rebuild_owed`;
      else yield* Effect.logInfo("The keyspace's log waits for a read another process holds: the next sweep clears it.");
    }).pipe(Effect.ensuring(Effect.ignore(sql.unsafe(`PRAGMA busy_timeout = ${was?.timeout ?? 0}`))));
  }).pipe(Effect.provide(client), Effect.orDie);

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
    ...docsOver(client),
    within: (body) =>
      Effect.suspend(() => {
        const wrote: string[] = [];
        return Effect.flatMap(SqlClient.SqlClient, (sql) => sql.withTransaction(body(txnOf(client, wrote)))).pipe(
          Effect.provide(client),
          (committing) => committed(committing, () => wrote),
          Effect.catchTag('SqlError', (err) => Effect.die(err)),
        );
      }),
    sinceKind: (revision, sources) => Effect.orDie(inTxn(kindSince(revision, sources))),
    tableRevisions: (table) => read(revisionsOfTable(table)),
    tableRevision: (table, namespace, name) => read(revisionOfRow(table, namespace, name)),
    rows: { all: (text, params) => Effect.withTracerEnabled(rowsOver(client).all(text, params), false) },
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
            if (to > compacted) yield* compactRange(to);
            yield* sql`INSERT INTO sweeps (head, at) VALUES (${head}, ${now})`;
            if (seen !== undefined) yield* sql`DELETE FROM sweeps WHERE at < ${seen.at}`;
            return to;
          }),
        ),
      ),
    compacted: read(compactedNow),
    copyTo: (file) => copiedTo(client, file),
    shrink: shrunkOver(client),
    rebuildOwed: read(owedNow),
    rebuilt: clearedOver(client),
    space: read(spaceNow),
    settings: read(settingsNow),
  } satisfies Keyspace;
}

/** The store whose own database `file` is (`keyspaceFile`), or undefined for any other keyspace. */
const storeOf = (file: string) => {
  const home = path.dirname(path.dirname(file));
  return file === keyspaceFile(home) ? home : undefined;
};

/** How long a closing client waits for another process's write before it leaves the statistics as they are, in milliseconds. */
const CLOSING_WAIT_MS = 1_000;

/**
 * SQLite's statistics brought up to date (`PRAGMA optimize`), as a client closes: it reads a sample of the tables this client asked that
 * have none or have changed much, so the planner knows how many rows an index leaves. What it cannot write is left for the next close.
 */
const optimized = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql.unsafe(`PRAGMA busy_timeout = ${CLOSING_WAIT_MS}`);
  yield* sql`PRAGMA optimize`;
}).pipe(Effect.ignore);

/**
 * Opens `file`, sets its pragmas and migrates it, into `scope`, its statistics brought up to date (`optimized`) as the scope closes;
 * refused `Invalid` where a newer release wrote it. Its folder and file are made its owner's alone (`db/` 0700, `state.db` 0600), as a
 * token's record was, whether it makes them or an older release made them at the umask's modes.
 */
const opened = (file: string, scope: Scope.Scope) =>
  Effect.gen(function* () {
    if (file !== ':memory:') {
      const home = storeOf(file);
      const refused = home === undefined || fs.existsSync(file) ? undefined : formerRefused(home, 0);
      if (refused !== undefined) return yield* new Invalid({ message: `${home}: ${refused.message}`, details: refused.details });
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
      yield* sql.unsafe(`PRAGMA journal_size_limit = ${LOG_LIMIT}`);
      yield* sql.unsafe(`PRAGMA cache_size = -${CACHE_KIB}`);
      yield* SqliteMigrator.run({ loader }).pipe(Effect.provideService(StoreOpened, storeOf(file)));
    }).pipe(Effect.provide(client));
    yield* Scope.addFinalizer(scope, Effect.provide(optimized, client));
    return client;
  }).pipe(
    Effect.catchTag('MigrationError', (err) =>
      isRefusal(err.cause)
        ? Effect.fail(new Invalid({ message: `${file}: ${err.cause.message}`, details: err.cause.details }))
        : err.kind === 'BadState' || err.cause instanceof KineNotMoved
          ? Effect.fail(
              new Invalid({
                message: `${file}: ${err.cause instanceof KineNotMoved ? err.cause.message : err.message}. Nothing was read or written.`,
                details: {
                  causes: [
                    { reason: 'FieldValueInvalid', field: err.cause instanceof KineNotMoved ? 'legacy_records' : 'effect_sql_migrations' },
                  ],
                },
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

/** The scope every keyspace's client lives in: the process's, closed as its command ends (`keyspacesClosed`). */
let processScope = Scope.makeUnsafe();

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
    ? Effect.suspend(() => Effect.map(opened(file, processScope), keyspaceOver))
    : OPENING.withPermits(1)(
        Effect.suspend(() => {
          const kept = OPENED.get(file);
          if (kept !== undefined) return Effect.succeed(kept);
          return Effect.map(opened(file, processScope), (client) => {
            const keyspace = keyspaceOver(client);
            OPENED.set(file, keyspace);
            return keyspace;
          });
        }),
      );

/**
 * Every keyspace this process opened closed, each one's statistics brought up to date: the last thing a command that lives as long as its
 * process does (`runMain`). One asked for afterwards is opened again.
 */
export const keyspacesClosed = OPENING.withPermits(1)(
  Effect.suspend(() => {
    const scope = processScope;
    processScope = Scope.makeUnsafe();
    OPENED.clear();
    return Scope.close(scope, Exit.void);
  }),
);

/**
 * The keyspace's file in the store `home`.
 * @param home The store's root folder.
 */
export const keyspaceFile = (home: string) => path.join(home, 'db', 'state.db');

/**
 * The keyspace of the store `home`: its file, made where there is none, opened and migrated.
 * @param home The store's root folder.
 */
export const storeKeyspace = (home: string) => keyspaceAt(keyspaceFile(home));

/**
 * The keyspace of the store `home` a read reads: undefined where the store has no keyspace file, so a read makes none. A store with no
 * file that still holds records of before is opened all the same, which refuses it, so none is read as empty.
 * @param home The store's root folder.
 */
export const storeKeyspaceHeld = (home: string) =>
  Effect.suspend(() =>
    fileReads.existsSync(keyspaceFile(home)) || formerRecordsLeft(home, 'new').length > 0 ? storeKeyspace(home) : Effect.succeed(undefined),
  );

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
