/**
 * What the keyspace's I/O holds that no law of its contract can (`contracts/keyspace.contract.ts` proves the decisions): a transaction
 * changes all of its rows or none; a write that was answered is on disk (write-ahead log, `synchronous=FULL`, read again after its
 * client closed); two clients writing one row from one revision write it once; a watch from a revision and a compaction answer changes,
 * `gone` and `ahead`; a pointer never dangles, judged in the write's transaction. And the migrations: applied once, a file older than
 * the floor or newer than the code refused `Invalid` and left as it was, Kine's end (its guard, the pointers it carries, the revisions it
 * folds) and the rebuild of the file once the drop freed its space.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteClient } from '@effect/sql-sqlite-node';
import { Effect, Exit, PubSub, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { storeWritesLayer, StoreWrites } from '../pace/pace.store.ts';
import { shrunkOnce } from './compact.verb.ts';
import { CACHE_KIB, keyspaceAt, keyspaceIn, LOG_LIMIT, type Keyspace, type KeyTxn, type KeyWriteOf } from './keyspace.store.ts';
import { KEYSPACE_FLOOR, KEYSPACE_MIGRATIONS, KEYSPACE_SCHEMA } from './schema.store.ts';
import { tableRowOf } from './keyspace.ts';
import { BINDINGS_NAMING_SQL, SESSION_PAGE_SQL, SESSION_TASK_SQL, SESSION_TOKEN_SQL, STANDING_TOKEN_SQL } from './access-tables.store.ts';
import { DOC_RANGE_SQL } from './tables.store.ts';
import { NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';

/** A fresh keyspace file of its own. */
const fileOf = () => path.join(scratch('wf-keyspace-'), 'db', 'state.db');

/** A write that makes its row. */
const create = (value: string) => ({ verb: 'create', expected: null, value }) satisfies KeyWriteOf;

/** A write that changes its row from `expected`, or overwrites where it is null. */
const update = (value: string, expected: number | null) => ({ verb: 'update', expected, value }) satisfies KeyWriteOf;

/** A write that deletes its row, whatever its revision. */
const remove = { verb: 'delete', expected: null, value: '' } satisfies KeyWriteOf;

/** What a refusal of the keyspace carries: its tag, why, and the key at fault for a pointer's. */
type Refused = { readonly _tag: string; readonly refusal?: string; readonly pointer?: string | null };

/** What an Effect answered, or the tag of what it failed with. */
async function answered<A>(effect: Effect.Effect<A, Refused>) {
  const exit = await Effect.runPromiseExit(effect);
  if (Exit.isSuccess(exit)) return exit.value;
  const failed = exit.cause.reasons.find((r) => r._tag === 'Fail');
  if (failed?._tag === 'Fail')
    return {
      refused: failed.error.refusal ?? failed.error._tag,
      ...(failed.error.pointer !== undefined && failed.error.pointer !== null ? { pointer: failed.error.pointer } : {}),
    };
  throw exit.cause;
}

/** The causes of the refusal an Effect failed with, each its reason and field. */
async function refusedWith(effect: Effect.Effect<unknown, Refused & { readonly message?: string }>) {
  const exit = await Effect.runPromiseExit(effect);
  assert.ok(Exit.isFailure(exit), 'it is refused');
  const failed = exit.cause.reasons.find((r) => r._tag === 'Fail');
  const details =
    failed?._tag === 'Fail' ? (failed.error as { details?: { causes?: { reason: string; field?: string }[] } }).details : undefined;
  return (details?.causes ?? []).map(({ reason, field }) => ({ reason, field }));
}

/** The file `file` read raw, outside the keyspace: what `sql` answers. */
function raw(file: string, sql: string, params: readonly (string | number)[] = []) {
  const db = new DatabaseSync(file);
  try {
    return db
      .prepare(sql)
      .all(...params)
      .map((row) => ({ ...row }));
  } finally {
    db.close();
  }
}

/** The file `file` changed by SQL outside the keyspace. */
function exec(file: string, sql: string) {
  const db = new DatabaseSync(file);
  try {
    db.exec(sql);
  } finally {
    db.close();
  }
}

/** A catalog row written in the transaction `tx`: the keyspace's shared write over a table that names no File. */
const catalog = (tx: KeyTxn, name: string, value: string, expected: number | null = null, verb: KeyWriteOf['verb'] = 'create') =>
  tx.put('catalogs', { verb, namespace: '', name, expected, columns: { doc: value }, files: [] });

/** A catalog row written in a transaction of its own. */
const putCatalog = (ks: Keyspace, name: string, value: string, expected: number | null = null, verb: KeyWriteOf['verb'] = 'create') =>
  ks.within((tx) => catalog(tx, name, value, expected, verb));

/** The doc of the catalog row `name`, undefined where none is there. */
const catalogDoc = (ks: Keyspace, name: string) =>
  Effect.map(
    ks.rows.all<{ readonly doc: string }>("SELECT doc FROM catalogs WHERE namespace = '' AND name = ?", [name]),
    (rows) => rows[0]?.doc,
  );

describe('the keyspace on disk', () => {
  test('a transaction body that wrote two rows and then is refused leaves the head and both rows as they were', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(putCatalog(ks, 'a', '1'));
    const head = await Effect.runPromise(ks.head);
    const done = await answered(
      ks.within((tx) =>
        Effect.gen(function* () {
          yield* catalog(tx, 'b', 'b');
          yield* catalog(tx, 'a', '2', a.revision, 'update');
          return yield* catalog(tx, 'a', '3', a.revision, 'update');
        }),
      ),
    );
    assert.deepEqual(done, { refused: 'stale' });
    assert.equal(await Effect.runPromise(ks.head), head);
    assert.equal(await Effect.runPromise(catalogDoc(ks, 'b')), undefined);
    assert.equal(await Effect.runPromise(catalogDoc(ks, 'a')), '1');
  });

  test("a transaction's rows take consecutive revisions, committed together", async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const made = await Effect.runPromise(
      ks.within((tx) => Effect.all([catalog(tx, 'a', '1'), catalog(tx, 'b', '2'), catalog(tx, 'c', '3')])),
    );
    assert.deepEqual(
      made.map((row) => row.revision),
      [1, 2, 3],
    );
    assert.equal(await Effect.runPromise(ks.head), 3);
  });

  test('the file is in write-ahead-log mode, writes synchronously in full and has its log and page cache sized, and a write answered is read after its client closed', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    assert.deepEqual(await Effect.runPromise(ks.settings), { journal: 'wal', synchronous: 2, logLimit: LOG_LIMIT, cacheKiB: CACHE_KIB });
    await Effect.runPromise(putCatalog(ks, 'a', 'kept'));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const again = Scope.makeUnsafe();
    const reopened = await Effect.runPromise(keyspaceIn(file, again));
    assert.equal(await Effect.runPromise(catalogDoc(reopened, 'a')), 'kept');
    await Effect.runPromise(Scope.close(again, Exit.void));
  });

  test('two clients of one file writing a row from the same revision: the first is written, the second refused stale', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const one = await Effect.runPromise(keyspaceIn(file, scope));
    const two = await Effect.runPromise(keyspaceIn(file, scope));
    const made = await Effect.runPromise(putCatalog(one, 'a', '0'));
    const first = await answered(putCatalog(one, 'a', '1', made.revision, 'update'));
    const second = await answered(putCatalog(two, 'a', '2', made.revision, 'update'));
    assert.deepEqual([typeof first === 'object' && 'revision' in first, second], [true, { refused: 'stale' }]);
    assert.equal(await Effect.runPromise(catalogDoc(two, 'a')), '1');
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });

  test('fibers of one process writing a row from the same revision at once: one is written, the other refused stale', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const made = await Effect.runPromise(putCatalog(ks, 'a', '0'));
    const answers = await Promise.all([
      answered(putCatalog(ks, 'a', '1', made.revision, 'update')),
      answered(putCatalog(ks, 'a', '2', made.revision, 'update')),
    ]);
    assert.deepEqual(
      answers.filter((a) => 'refused' in a),
      [{ refused: 'stale' }],
    );
  });

  test('a watch replays every change after its revision; past a compaction it is gone, past the head ahead', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(putCatalog(ks, 'a', '1'));
    const b = await Effect.runPromise(putCatalog(ks, 'a', '2', a.revision, 'update'));
    await Effect.runPromise(putCatalog(ks, 'a', '', b.revision, 'delete'));
    const head = await Effect.runPromise(ks.head);
    const since = await Effect.runPromise(ks.sinceKind(a.revision, { tables: ['catalogs'] }));
    assert.deepEqual('tableChanges' in since ? since.tableChanges.map((c) => [c.revision, c.deleted]) : since, [
      [b.revision, false],
      [head, true],
    ]);
    assert.deepEqual(await Effect.runPromise(ks.sinceKind(head + 1, { tables: ['catalogs'] })), { refused: 'ahead' });
    await Effect.runPromise(ks.compact(WINDOW, T0));
    assert.equal(await Effect.runPromise(ks.compact(WINDOW, T0 + WINDOW + 1)), head);
    assert.deepEqual(await Effect.runPromise(ks.sinceKind(0, { tables: ['catalogs'] })), { refused: 'gone' });
    assert.deepEqual(await Effect.runPromise(ks.sinceKind(head, { tables: ['catalogs'] })), { tableChanges: [], head });
  });

  test('a compaction keeps what the last sweep of at least the window ago had not seen', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    const a = await Effect.runPromise(putCatalog(ks, 'a', '1'));
    await Effect.runPromise(putCatalog(ks, 'a', '2', a.revision, 'update'));
    const seen = await Effect.runPromise(ks.head);
    assert.equal(await Effect.runPromise(ks.compact(WINDOW, T0)), 0);
    await Effect.runPromise(putCatalog(ks, 'b', '3'));
    assert.equal(await Effect.runPromise(ks.compact(WINDOW, T0 + WINDOW - 1)), 0);
    const head = await Effect.runPromise(ks.head);
    const later = await Effect.runPromise(ks.compact(WINDOW, T0 + WINDOW + 1));
    assert.equal(later, seen);
    const resumed = await Effect.runPromise(ks.sinceKind(seen, { tables: ['catalogs'] }));
    assert.deepEqual('tableChanges' in resumed ? resumed.tableChanges.map((c) => c.revision) : resumed, [head]);
    const other = Effect.scoped(
      Effect.flatMap(
        Effect.flatMap(Effect.scope, (scope) => keyspaceIn(file, scope)),
        (reopened) => reopened.compact(WINDOW, T0 + WINDOW + 2),
      ),
    );
    assert.equal(await Effect.runPromise(other), seen);
  });
});

const WINDOW = 300_000;
const T0 = 1_000_000;

describe('a pointer never dangles', () => {
  const FILE = { table: 'files', namespace: 'acme', name: 'file_a' } as const;

  const file = (tx: KeyTxn) =>
    tx.put('files', {
      verb: 'create',
      namespace: FILE.namespace,
      name: FILE.name,
      expected: null,
      columns: { digest: 'sha256:a', size: 1, created_at: 'now', doc: 'f' },
      files: [],
    });

  const card = (tx: KeyTxn, name: string, files: readonly string[]) =>
    tx
      .put('cards', { verb: 'create', namespace: FILE.namespace, name, expected: null, columns: { filed_at: 'now', doc: 'c' }, files })
      .pipe(
        Effect.tap(() =>
          Effect.forEach(files, (f) =>
            tx.rows.run('INSERT INTO card_files (card_namespace, card, namespace, file) VALUES (?, ?, ?, ?)', [
              FILE.namespace,
              name,
              FILE.namespace,
              f,
            ]),
          ),
        ),
      );

  test('REFUSED dangling: a row that names a File never written, the head unchanged', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const head = await Effect.runPromise(ks.head);
    assert.deepEqual(await answered(ks.within((tx) => card(tx, 'c', ['file_none']))), {
      refused: 'dangling',
      pointer: '/registry/files/acme/file_none',
    });
    assert.equal(await Effect.runPromise(ks.head), head);
  });

  test('REFUSED referenced: the delete of a File a live row names, and the File still there', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(ks.within(file));
    await Effect.runPromise(ks.within((tx) => card(tx, 'c', [FILE.name])));
    assert.deepEqual(
      await answered(
        ks.within((tx) =>
          tx.put('files', { verb: 'delete', namespace: FILE.namespace, name: FILE.name, expected: null, columns: {}, files: [] }),
        ),
      ),
      { refused: 'referenced', pointer: '/registry/cards/c' },
    );
    const held = await Effect.runPromise(ks.rows.all("SELECT 1 FROM files WHERE namespace = 'acme' AND name = 'file_a'"));
    assert.equal(held.length, 1);
  });

  test('a transaction whose second write dangles writes neither', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const done = await answered(
      ks.within((tx) =>
        Effect.gen(function* () {
          yield* file(tx);
          return yield* card(tx, 'c', ['file_none']);
        }),
      ),
    );
    assert.deepEqual(done, { refused: 'dangling', pointer: '/registry/files/acme/file_none' });
    assert.equal((await Effect.runPromise(ks.rows.all('SELECT 1 FROM files'))).length, 0);
  });
});

/** The id the baseline and the drop are recorded under, as the migrations' ids say. */
const BASELINE = 13;

/** What takes a file back to before `0034_deletions`: no file kept of a run that is gone, and no factory's delete. */
const NO_DELETIONS = `${NO_DAEMON_STATE} DROP TABLE factory_deletions; DROP INDEX product_folders_gone_index; DROP INDEX product_folders_former_index;
  ALTER TABLE product_folders DROP COLUMN run_gone; ALTER TABLE product_folders DROP COLUMN former_factory;`;

/** What takes a file back to before `0033_strays`: no row of a file no run names. */
const NO_STRAYS = 'DROP TABLE strays; DROP INDEX run_folders_transcript_index;';

/** What undoes the days a finished run keeps its folders, as a file of the release before them has none. */
const NO_RETENTION = `${NO_STRAYS} DROP TABLE retention; ALTER TABLE runs DROP COLUMN letGo; ALTER TABLE runs DROP COLUMN folders_not_before;`;

/** What takes a file back to before `0031_headers_moved`: nothing says it is owed a rebuild. */
const NO_OWED = `${NO_DELETIONS} ${NO_RETENTION} DROP TABLE rebuild_owed;`;

/** What takes a file back to before `0030_run_folders`: no row of a folder a run left. */
const NO_FOLDERS = `${NO_OWED} DROP TABLE run_folders;`;

/** What takes a file back to before `0029_product_list`: no mark of a removal asked, and no index of the list's. */
const NO_LIST = `${NO_FOLDERS} DROP INDEX products_removing_index;
  ALTER TABLE products DROP COLUMN removing;
  DROP INDEX product_folders_factory_index;
  DROP INDEX product_folders_step_index;`;

/** What takes a file back to before `0028_product_base`: nothing said of how a file compared to its run's base. */
const NO_BASE = `${NO_LIST} ALTER TABLE products DROP COLUMN base_ref; ALTER TABLE products DROP COLUMN at_base;`;

/** What takes a file back to before `0027_products`: no row of a step's files, and no revision a run was last looked at for them. */
const NO_PRODUCTS = `${NO_FOLDERS} DROP INDEX runs_products_due_index;
  ALTER TABLE runs DROP COLUMN products_seen;
  DROP TABLE products;
  DROP TABLE product_folders;`;

/** What takes a file back to before `0026_task_packs`: nor any pack of tasks' journals. */
const NO_PACKS = `${NO_PRODUCTS} DROP TABLE packed_tasks; DROP TABLE task_packs;`;

/** What takes a file back to before `0025_activity_spans`: nor any table of how long each factory was idle. */
const NO_SPANS = `${NO_PACKS} DROP TABLE activity_spans;`;

/** What takes a file back to before `0024_feed_folded`: nor any table of what the feed carries of the lines it dropped. */
const NO_FOLDED = `${NO_SPANS} DROP TABLE feed_folded;`;

/** `db` as before `0026_task_packs`. */
const beforePacks = (db: DatabaseSync) => db.exec(NO_PACKS);

/** `db` as before `0025_activity_spans`. */
const beforeSpans = (db: DatabaseSync) => db.exec(NO_SPANS);

/** `db` as before `0024_feed_folded`. */
const beforeFolded = (db: DatabaseSync) => db.exec(NO_FOLDED);

/** `db` with the indexes it had before `0023_read_indexes`. */
const beforeReadIndexes = (db: DatabaseSync) => {
  for (const index of ['runs_stamps', 'runs_finished', 'runs_namespace_finished', 'runs_card', 'files_name'])
    db.exec(`DROP INDEX ${index}_index`);
  db.exec('CREATE INDEX runs_card_index ON runs (card)');
  db.exec('CREATE INDEX tries_task_index ON tries (task)');
  db.exec("CREATE INDEX run_duties_owed_index ON run_duties (name, run) WHERE mark IN ('asked', 'failed')");
  db.exec('CREATE INDEX proposals_phase_index ON proposals (namespace, phase)');
};

/** `db` with no table of what was told of each run's lifecycle events, as before `0022_run_events`. */
const beforeEvents = (db: DatabaseSync) => {
  beforeFolded(db);
  beforeReadIndexes(db);
  db.exec('DROP TABLE run_events');
};

/** `db` with no column of the holds lifted off a run, as before `0021_run_holds_lifted`. */
const beforeLifted = (db: DatabaseSync) => {
  beforeEvents(db);
  db.exec('ALTER TABLE runs DROP COLUMN lifted');
};

/** `db` with a finished run's wall time in a column of its own, as before `0020_run_clock_recounted`. */
const beforeClock = (db: DatabaseSync) => {
  beforeLifted(db);
  db.exec('ALTER TABLE run_facts ADD COLUMN wall_ms INTEGER');
};

/** `db` with no factory ledger, no column of a run's teardown and no table of its duties, as before `0016_run_teardown`. */
const beforeTeardown = (db: DatabaseSync) => {
  beforeClock(db);
  for (const table of ['factory_ledgers', 'factory_ledger_files', 'factory_ledger_writes', 'run_duties', 'session_attempts'])
    db.exec(`DROP TABLE ${table}`);
  db.exec('DROP INDEX runs_teardown_index');
  for (const column of ['active_ms', 'teardown_due', 'teardown']) db.exec(`ALTER TABLE runs DROP COLUMN ${column}`);
};

/** A file as the release before this one left it: `file` opened by this release, then given Kine's tables and recorded at the baseline. */
async function releaseBefore(file: string, kine: (db: DatabaseSync) => void = () => {}) {
  const scope = Scope.makeUnsafe();
  await Effect.runPromise(keyspaceIn(file, scope));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  const db = new DatabaseSync(file);
  try {
    db.exec('DROP TABLE run_frozen');
    beforeTeardown(db);
    db.exec(`DELETE FROM effect_sql_migrations WHERE migration_id > ${BASELINE}`);
    db.exec(
      `CREATE TABLE kine (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, created INTEGER, deleted INTEGER, create_revision INTEGER, prev_revision INTEGER, lease INTEGER, value BLOB, old_value BLOB)`,
    );
    db.exec('CREATE TABLE kine_pointers (name TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY (name, target))');
    db.exec('CREATE TABLE kind_moves (kind TEXT PRIMARY KEY, revision INTEGER NOT NULL)');
    kine(db);
  } finally {
    db.close();
  }
}

/** A live row of `kine` at `name`, the revision `id`. */
const kineRow = (db: DatabaseSync, id: number, name: string, value = 'v') =>
  db
    .prepare(
      'INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value) VALUES (?, ?, 1, 0, ?, 0, 0, ?, ?)',
    )
    .run(id, name, id, value, '');

/** The names of the tables of `file`. */
const tablesOf = (file: string) =>
  raw(file, "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").map((r) => String(r.name));

describe("the keyspace's tables, migrated by Effect's Migrator", () => {
  test('a new file records every migration of the code, once, however many clients open it, and has no Kine table', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(keyspaceIn(file, scope));
    assert.deepEqual(
      raw(file, 'SELECT migration_id FROM effect_sql_migrations ORDER BY migration_id').map((r) => r.migration_id),
      Object.keys(KEYSPACE_MIGRATIONS).map((key) => Number.parseInt(key, 10)),
    );
    assert.equal(KEYSPACE_SCHEMA, 38);
    assert.ok(tablesOf(file).includes('run_frozen'));
    for (const gone of ['kine', 'kine_pointers', 'kind_moves', 'task_imports'])
      assert.ok(!tablesOf(file).includes(gone), `${gone} is not there`);
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });

  test("a file of the release before a file's row said how it compared to the base keeps its rows, none compared", async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    exec(file, NO_BASE);
    exec(file, 'DELETE FROM effect_sql_migrations WHERE migration_id > 27');
    exec(
      file,
      "INSERT INTO product_folders (id, run, run_created, step, factory, try, ended, checked, removed) VALUES (1, 'r', 1, 's', 'f', 1, 1, 0, 0)",
    );
    exec(file, "INSERT INTO products (folder, path, size, written_ms, state) VALUES (1, 'a.png', 3, 4, 'kept')");
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(
      raw(file, 'SELECT * FROM products').map((row) => ({ ...row })),
      [{ folder: 1, path: 'a.png', size: 3, written_ms: 4, state: 'kept', base_ref: null, at_base: null, removing: 0 }],
    );
    assert.deepEqual(
      raw(file, 'SELECT run, factory, run_gone, former_factory FROM product_folders').map((row) => ({ ...row })),
      [{ run: 'r', factory: 'f', run_gone: 0, former_factory: null }],
      'its run is there still',
    );
  });

  test('a file of the release before runs had duties gains their table, empty, and keeps its rows', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(putCatalog(ks, 'a', 'a'));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      beforeReadIndexes(db);
    } finally {
      db.close();
    }
    for (const table of ['run_duties', 'session_attempts']) exec(file, `DROP TABLE ${table}`);
    exec(file, 'ALTER TABLE run_facts ADD COLUMN wall_ms INTEGER');
    exec(file, 'ALTER TABLE runs DROP COLUMN lifted');
    exec(file, 'DROP TABLE run_events');
    exec(file, NO_FOLDED);
    exec(file, 'DELETE FROM effect_sql_migrations WHERE migration_id >= 18');
    const rows = raw(file, 'SELECT namespace, name, revision, doc FROM catalogs');
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT run, name FROM run_duties'), []);
    assert.deepEqual(raw(file, 'SELECT namespace, name, revision, doc FROM catalogs'), rows);
  });

  test("a file a client closed holds SQLite's statistics of what the client asked, and a file it only refused holds none", async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(putCatalog(ks, 'a', 'a'));
    await Effect.runPromise(ks.rows.all("SELECT name FROM catalogs WHERE namespace = '' AND name = 'a'", []));
    assert.ok(!tablesOf(file).includes('sqlite_stat1'), 'none while it is open');
    await Effect.runPromise(Scope.close(scope, Exit.void));
    assert.deepEqual(raw(file, "SELECT tbl FROM sqlite_stat1 WHERE tbl = 'catalogs'"), [{ tbl: 'catalogs' }]);
    exec(file, 'DROP TABLE sqlite_stat1');
    exec(file, `INSERT INTO effect_sql_migrations (migration_id, name) VALUES (${KEYSPACE_SCHEMA + 1}, 'newer')`);
    const again = Scope.makeUnsafe();
    assert.deepEqual(await answered(keyspaceIn(file, again)), { refused: 'Invalid' });
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.ok(!tablesOf(file).includes('sqlite_stat1'));
  });

  test("a file of the release before the long-lived sessions' attempts gains their table, empty, and keeps its rows", async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(putCatalog(ks, 'a', 'a'));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      beforeReadIndexes(db);
    } finally {
      db.close();
    }
    exec(file, 'DROP TABLE session_attempts');
    exec(file, 'ALTER TABLE run_facts ADD COLUMN wall_ms INTEGER');
    exec(file, 'ALTER TABLE runs DROP COLUMN lifted');
    exec(file, 'DROP TABLE run_events');
    exec(file, NO_FOLDED);
    exec(file, 'DELETE FROM effect_sql_migrations WHERE migration_id >= 19');
    const rows = raw(file, 'SELECT namespace, name, revision, doc FROM catalogs');
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT task FROM session_attempts'), []);
    assert.deepEqual(raw(file, 'SELECT namespace, name, revision, doc FROM catalogs'), rows);
  });

  test('REFUSED: a file whose migrations stop below the floor is Invalid, naming the release to open it with, its bytes unchanged', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    exec(file, `DELETE FROM effect_sql_migrations WHERE migration_id >= ${KEYSPACE_FLOOR}`);
    exec(file, "INSERT INTO effect_sql_migrations (migration_id, name) VALUES (12, '0012_access')");
    const before = fs.readFileSync(file);
    const again = Scope.makeUnsafe();
    const causes = await refusedWith(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(causes, [{ reason: 'FieldValueInvalid', field: 'effect_sql_migrations' }]);
    assert.deepEqual(raw(file, 'SELECT migration_id FROM effect_sql_migrations'), [{ migration_id: 12 }]);
    assert.equal(fs.readFileSync(file).length, before.length);
  });

  test('REFUSED: a file a newer release wrote is Invalid, and its rows and migrations are left as they were', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(putCatalog(ks, 'a', 'a'));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    exec(file, `INSERT INTO effect_sql_migrations (migration_id, name) VALUES (${KEYSPACE_SCHEMA + 1}, 'newer')`);
    const rows = raw(file, 'SELECT namespace, name, revision, doc FROM catalogs');
    const migrations = raw(file, 'SELECT migration_id, name FROM effect_sql_migrations ORDER BY migration_id');
    const again = Scope.makeUnsafe();
    assert.deepEqual(await answered(keyspaceIn(file, again)), { refused: 'Invalid' });
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT namespace, name, revision, doc FROM catalogs'), rows);
    assert.deepEqual(raw(file, 'SELECT migration_id, name FROM effect_sql_migrations ORDER BY migration_id'), migrations);
  });
});

/** A finished run's row, closed, with the outcome given, and its `run_facts` row holding the fact given, null for none. */
function planted(db: DatabaseSync, name: string, outcome: string, fact: unknown, unreadable = 0) {
  db.prepare(
    `INSERT INTO runs (namespace, name, revision, created_revision, doc, run_namespace, stamp_revision, open, state, outcome) VALUES ('', ?, 1, 1, '{"agentFiles":{}}', '', 1, 0, 'finished', ?)`,
  ).run(name, outcome);
  db.prepare(
    "INSERT INTO run_facts (run, workflow, created_at, day, unreadable, doc) VALUES (?, 'quick', '2026-12-01T00:00:00.000Z', '2026-12-01', ?, ?)",
  ).run(name, unreadable, JSON.stringify({ frozen: {}, run: fact }));
}

describe('the runs that succeeded with no fact, counted again', () => {
  test('a run that succeeded whose row has no fact loses the row and is opened again; every other run is left as it was', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      planted(db, 'landed', 'succeeded', null);
      planted(db, 'counted', 'succeeded', { day: '2026-12-01', steps: [], agents: [], rounds: [] });
      planted(db, 'failed', 'failed', null);
      planted(db, 'unread', 'succeeded', null, 1);
    } finally {
      db.close();
    }
    await Effect.runPromise(KEYSPACE_MIGRATIONS['0015_run_facts_recounted'].pipe(Effect.provide(SqliteClient.layer({ filename: file }))));
    assert.deepEqual(raw(file, 'SELECT name, open FROM runs ORDER BY name'), [
      { name: 'counted', open: 0 },
      { name: 'failed', open: 0 },
      { name: 'landed', open: 1 },
      { name: 'unread', open: 0 },
    ]);
    assert.deepEqual(
      raw(file, 'SELECT run FROM run_facts ORDER BY run').map((r) => r.run),
      ['counted', 'failed', 'unread'],
    );
  });
});

describe('the runs measured before a wait on other runs had a part of the clock', () => {
  test('each finished run is opened with its clock in its facts row, an open one is judged again, and no row is lost', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const clock = { wallMs: 9, sessionsMs: 5, checksMs: 1, personMs: 1, slotMs: 1, restMs: 1 };
    const status = (of: object) => JSON.stringify({ status: { ...of } });
    const db = new DatabaseSync(file);
    try {
      beforeClock(db);
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 19');
      for (const name of ['landed', 'unclocked', 'garbled', 'unstated']) planted(db, name, 'succeeded', { day: '2026-12-01' });
      db.exec("INSERT INTO run_facts (run, workflow, created_at, day, unreadable, doc) VALUES ('gone', 'quick', '', '', 0, '{}')");
      planted(db, 'going', 'succeeded', null);
      db.exec("DELETE FROM run_facts WHERE run = 'going'");
      db.exec("UPDATE runs SET state = 'inFlight', outcome = NULL, open = 1 WHERE name = 'going'");
      const say = db.prepare("UPDATE runs SET fingerprint = 'f', status = ? WHERE name = ?");
      say.run(status({ clock }), 'landed');
      say.run(status({ clock }), 'going');
      say.run(status({ clock: null }), 'unclocked');
      say.run('{', 'garbled');
    } finally {
      db.close();
    }
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    const runs = raw(file, 'SELECT name, open, fingerprint, status FROM runs');
    const of = (name: string) => runs.find((r) => r.name === name);
    assert.ok(runs.every((r) => r.open === 1));
    assert.deepEqual([of('going')?.fingerprint, of('landed')?.fingerprint], [null, 'f']);
    for (const name of ['landed', 'going'])
      assert.deepEqual(JSON.parse(String(of(name)?.status)), { status: { clock: { ...clock, runsMs: 0, cardsMs: 0 } } });
    assert.deepEqual([of('unclocked')?.status, of('garbled')?.status, of('unstated')?.status], [status({ clock: null }), '{', null]);
    assert.deepEqual(
      raw(file, 'SELECT run, doc FROM run_facts ORDER BY run').map((r) => [r.run, JSON.parse(String(r.doc)).clock]),
      [
        ['garbled', null],
        ['gone', null],
        ['landed', { ...clock, runsMs: 0, cardsMs: 0 }],
        ['unclocked', null],
        ['unstated', null],
      ],
    );
    assert.ok(!raw(file, "SELECT name FROM pragma_table_info('run_facts')").some((c) => c.name === 'wall_ms'));
  });
});

describe('the runs held before a hold lifted was kept', () => {
  test('each clock gains the wait on a card, and the runs a hold stands on alone are judged again', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const clock = { wallMs: 9, sessionsMs: 5, checksMs: 1, personMs: 1, slotMs: 1, runsMs: 0, restMs: 1 };
    const db = new DatabaseSync(file);
    try {
      beforeLifted(db);
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 20');
      for (const name of ['landed', 'called-off', 'going', 'held']) planted(db, name, 'succeeded', { day: '2026-12-01' });
      db.prepare("UPDATE run_facts SET doc = json_set(doc, '$.clock', json(?)) WHERE run <> 'going'").run(JSON.stringify(clock));
      db.prepare("UPDATE runs SET open = 0, fingerprint = 'f', status = ?").run(JSON.stringify({ status: { clock } }));
      db.exec("UPDATE runs SET state = 'inFlight', outcome = NULL, open = 1 WHERE name IN ('going', 'held')");
      db.exec("UPDATE runs SET hold = '{}' WHERE name IN ('called-off', 'held')");
      db.exec("UPDATE runs SET status = '{' WHERE name = 'going'");
    } finally {
      db.close();
    }
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(
      raw(file, 'SELECT name, open, fingerprint, lifted FROM runs ORDER BY name').map((r) => [r.name, r.open, r.fingerprint, r.lifted]),
      [
        ['called-off', 1, 'f', null],
        ['going', 1, 'f', null],
        ['held', 1, null, null],
        ['landed', 0, 'f', null],
      ],
    );
    const [landed] = raw(file, "SELECT status FROM runs WHERE name = 'landed'");
    assert.deepEqual(JSON.parse(String(landed?.status)).status.clock, { ...clock, cardsMs: 0 });
    assert.deepEqual(
      raw(file, 'SELECT run, doc FROM run_facts ORDER BY run').map((r) => JSON.parse(String(r.doc)).clock?.cardsMs),
      [0, undefined, 0, 0],
    );
  });
});

describe('the feed written before it was bounded', () => {
  test('it keeps every line, and carries nothing', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      beforeFolded(db);
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 23');
      db.exec("INSERT INTO feed (line) VALUES ('one'), ('two')");
    } finally {
      db.close();
    }
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT id, line FROM feed ORDER BY id'), [
      { id: 1, line: 'one' },
      { id: 2, line: 'two' },
    ]);
    assert.deepEqual(raw(file, 'SELECT floor FROM feed_folded'), []);
  });
});

describe('the runs made before their lifecycle events were told', () => {
  test('each keeps its row and is given none of what was told of its events, so none of them is told again', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      beforeEvents(db);
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 21');
      for (const name of ['landed', 'going']) planted(db, name, 'succeeded', { day: '2026-12-01' });
    } finally {
      db.close();
    }
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT name FROM runs ORDER BY name'), [{ name: 'going' }, { name: 'landed' }]);
    assert.deepEqual(raw(file, 'SELECT run FROM run_events'), []);
  });
});

describe('the factories run before their idle time was measured', () => {
  test('a file gains the table of it, empty, and keeps its runs: the time before is never measured', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      beforeSpans(db);
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 24');
      planted(db, 'landed', 'succeeded', { day: '2026-12-01' });
    } finally {
      db.close();
    }
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT name FROM runs'), [{ name: 'landed' }]);
    assert.deepEqual(raw(file, 'SELECT factory FROM activity_spans'), []);
  });
});

describe('the tasks of a store from before their journals were packed', () => {
  test('a file gains the packs, empty, and keeps every entry in its row', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      beforePacks(db);
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 25');
      db.exec(
        `INSERT INTO tasks VALUES ('a', 2, 1, 2); INSERT INTO task_events (task, seq, doc) VALUES ('a', 1, '{"kind":"filed"}'), ('a', 2, '{}')`,
      );
    } finally {
      db.close();
    }
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(
      raw(file, 'SELECT task, seq, doc FROM task_events ORDER BY seq').map((row) => ({ ...row })),
      [
        { task: 'a', seq: 1, doc: '{"kind":"filed"}' },
        { task: 'a', seq: 2, doc: '{}' },
      ],
    );
    assert.deepEqual(raw(file, 'SELECT task FROM packed_tasks'), []);
  });
});

describe('the runs that ended before a run had a teardown', () => {
  test('each has its last activity off its record and is due for a look at once', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const at = Date.parse('2026-12-20T10:00:00.000Z');
    const db = new DatabaseSync(file);
    try {
      planted(db, 'landed', 'succeeded', null);
      planted(db, 'failed', 'failed', null);
      db.exec(
        `UPDATE runs SET state = 'finished', finished_ms = ${at + 5}, created_at = NULL, doc = '{"agentFiles":{}}' WHERE name = 'landed'`,
      );
      db.exec(
        `UPDATE runs SET state = 'waiting', finished_ms = NULL, created_at = NULL, doc = '{"agentFiles":{},"steps":{"a":{"settledAt":"2026-12-20T10:00:00.000Z"}}}' WHERE name = 'failed'`,
      );
      beforeTeardown(db);
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 15');
    } finally {
      db.close();
    }
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT name, active_ms, teardown_due, teardown FROM runs ORDER BY name'), [
      { name: 'failed', active_ms: at, teardown_due: 0, teardown: null },
      { name: 'landed', active_ms: at + 5, teardown_due: 0, teardown: null },
    ]);
  });
});

describe('the runs that ended before their folders had days', () => {
  test('each is given a week before any of its folders goes and is due for a look at once, and an open one is given none', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const db = new DatabaseSync(file);
    try {
      for (const name of ['failed', 'landed', 'open']) planted(db, name, name === 'landed' ? 'succeeded' : 'failed', null);
      db.exec(`${NO_DELETIONS} ${NO_RETENTION}`);
      db.exec("UPDATE runs SET state = 'finished', phase = 'succeeded', teardown_due = NULL WHERE name = 'landed'");
      db.exec("UPDATE runs SET state = 'waiting', phase = 'failed', teardown_due = NULL WHERE name = 'failed'");
      db.exec("UPDATE runs SET state = 'inFlight', phase = 'running', teardown_due = NULL WHERE name = 'open'");
      db.exec('DELETE FROM effect_sql_migrations WHERE migration_id > 31');
    } finally {
      db.close();
    }
    const from = Date.now();
    const again = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    const week = 7 * 24 * 60 * 60 * 1000;
    const given = raw(file, 'SELECT name, teardown_due AS due, folders_not_before AS until FROM runs ORDER BY name');
    assert.deepEqual(
      given.map(({ name, due, until }) => [
        name,
        due,
        until === null ? null : Number(until) - week >= from - 1000 && Number(until) - week - 1000 <= Date.now(),
      ]),
      [
        ['failed', 0, true],
        ['landed', 0, true],
        ['open', null, null],
      ],
    );
  });
});

describe("Kine's end", () => {
  const RUN = '/registry/runs/x';

  test('REFUSED: a file whose Kine still holds a record the release before moves is Invalid, naming it, and its bytes are unchanged', async () => {
    const file = fileOf();
    await releaseBefore(file, (db) => kineRow(db, 1, RUN));
    const before = raw(file, 'SELECT id, name FROM kine');
    const again = Scope.makeUnsafe();
    const causes = await refusedWith(keyspaceIn(file, again));
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(causes, [{ reason: 'FieldValueInvalid', field: 'legacy_records' }]);
    assert.deepEqual(raw(file, 'SELECT id, name FROM kine'), before);
    assert.deepEqual(raw(file, 'SELECT MAX(migration_id) AS id FROM effect_sql_migrations'), [{ id: BASELINE }]);
    assert.ok(tablesOf(file).includes('kine'));
  });

  test('REFUSED: a file whose Kine still holds a marker or an ask of a run that has a row is Invalid, and Kine is left', async () => {
    for (const key of ['/registry/runmarks/r/cancelled', '/registry/asks/r/retry-a-1']) {
      const file = fileOf();
      const scope0 = Scope.makeUnsafe();
      const first = await Effect.runPromise(keyspaceIn(file, scope0));
      await Effect.runPromise(
        first.within((tx) =>
          tx.put('runs', {
            verb: 'create',
            namespace: '',
            name: 'r',
            expected: null,
            columns: { doc: '{"agentFiles":{}}', run_namespace: '', stamp_revision: 0, open: 0 },
            files: [],
          }),
        ),
      );
      await Effect.runPromise(Scope.close(scope0, Exit.void));
      await releaseBefore(file, (db) => kineRow(db, 1, key));
      const again = Scope.makeUnsafe();
      assert.deepEqual(await answered(keyspaceIn(file, again)), { refused: 'Invalid' }, `${key} of a run with a row is refused`);
      await Effect.runPromise(Scope.close(again, Exit.void));
      assert.ok(tablesOf(file).includes('kine'), 'and Kine is left');
    }
  });

  test('a record Kine holds that no table or run names (an ask of a run with no row, an orphan) is dropped with it', async () => {
    const file = fileOf();
    await releaseBefore(file, (db) => {
      kineRow(db, 1, '/registry/asks/ghost/retry-a-1');
      kineRow(db, 2, '/registry/orphan/thing');
    });
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    for (const gone of ['kine', 'kine_pointers', 'kind_moves']) assert.ok(!tablesOf(file).includes(gone), `${gone} is dropped`);
    assert.deepEqual(raw(file, 'SELECT MAX(migration_id) AS id FROM effect_sql_migrations'), [{ id: KEYSPACE_SCHEMA }]);
  });

  test('the pointers of a run to the frozen records it froze are carried, and a frozen record a run names is kept', async () => {
    const file = fileOf();
    const scope0 = Scope.makeUnsafe();
    const first = await Effect.runPromise(keyspaceIn(file, scope0));
    await Effect.runPromise(first.within((tx) => tx.docWrite('/registry/frozen/h', create('f'))));
    await Effect.runPromise(
      first.within((tx) =>
        tx.put('runs', {
          verb: 'create',
          namespace: '',
          name: 'r',
          expected: null,
          columns: { doc: '{"agentFiles":{}}', run_namespace: '', stamp_revision: 0, open: 0 },
          files: [],
        }),
      ),
    );
    await Effect.runPromise(Scope.close(scope0, Exit.void));
    await releaseBefore(file, (db) => {
      db.prepare("INSERT INTO kine_pointers (name, target) VALUES ('/registry/runs/r', '/registry/frozen/h')").run();
      db.prepare("INSERT INTO kine_pointers (name, target) VALUES ('/registry/runs/none', '/registry/frozen/h')").run();
    });
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    assert.deepEqual(
      raw(file, 'SELECT run, frozen FROM run_frozen').map((r) => ({ ...r })),
      [{ run: 'r', frozen: 'h' }],
    );
    assert.deepEqual(await answered(ks.docWrite('/registry/frozen/h', remove)), { refused: 'referenced', pointer: '/registry/runs/r' });
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });

  test('the revisions the kinds moved at are folded into the revision compacted up to, so a watch from before is refused gone', async () => {
    const file = fileOf();
    await releaseBefore(file, (db) => {
      db.prepare("INSERT INTO kind_moves (kind, revision) VALUES ('cards', 50)").run();
      db.prepare('UPDATE store_revision SET head = 60, compacted = 10').run();
    });
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    assert.equal(await Effect.runPromise(ks.compacted), 50);
    assert.deepEqual(await Effect.runPromise(ks.sinceKind(40, { tables: ['cards'] })), { refused: 'gone' });
    assert.deepEqual(await Effect.runPromise(ks.sinceKind(55, { tables: ['cards'] })), { tableChanges: [], head: 60 });
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });
});

describe('the file rebuilt once the drop freed its space', () => {
  const bytes = (file: string) => {
    const db = new DatabaseSync(file);
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.close();
    return fs.statSync(file).size;
  };

  test('after the drop of a Kine that held 20 MiB, one sweep rebuilds the file and a second does not', async () => {
    const file = fileOf();
    await releaseBefore(file, (db) => {
      const filler = 'x'.repeat(1_000_000);
      for (let n = 1; n <= 20; n++) kineRow(db, n, `/registry/orphan/${n}`, filler);
    });
    const ks = await Effect.runPromise(keyspaceAt(file));
    const space = await Effect.runPromise(ks.space);
    assert.ok(space.free >= 15_000_000, `the drop left ${space.free} bytes free`);
    const before = bytes(file);
    assert.equal(await Effect.runPromise(shrunkOnce(ks)), true, 'a file a quarter free is rebuilt');
    assert.equal((await Effect.runPromise(ks.space)).free, 0);
    assert.ok(bytes(file) < before / 2, 'and it is smaller');
    assert.equal(await Effect.runPromise(shrunkOnce(ks)), false, 'a second sweep does not rebuild it again');
  });

  test('a file with little free space is left as it is', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(putCatalog(ks, 'a', '1'));
    await Effect.runPromise(putCatalog(ks, 'a', '', null, 'delete'));
    assert.equal(await Effect.runPromise(shrunkOnce(ks)), false);
  });

  test('the write-ahead log a rebuild filled is cut back to its limit by the writes after it', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    for (let n = 0; n < 24; n++) await Effect.runPromise(putCatalog(ks, `big-${n}`, 'x'.repeat(1_000_000)));
    for (let n = 0; n < 4; n++) await Effect.runPromise(putCatalog(ks, `big-${n}`, '', null, 'delete'));
    assert.equal(await Effect.runPromise(ks.shrink), true);
    const log = () => fs.statSync(`${file}-wal`).size;
    assert.ok(log() > 2 * LOG_LIMIT, `the rebuild wrote the file to the log: ${log()} bytes`);
    for (let n = 0; n < 3; n++) await Effect.runPromise(putCatalog(ks, `small-${n}`, 'x'));
    assert.ok(log() <= LOG_LIMIT, `the log is ${log()} bytes`);
  });

  test('shrink rebuilds the file and every row reads as it did', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(putCatalog(ks, 'a', '1'));
    await Effect.runPromise(putCatalog(ks, 'a', '2', null, 'update'));
    assert.equal(await Effect.runPromise(ks.shrink), true);
    assert.equal(await Effect.runPromise(catalogDoc(ks, 'a')), '2');
  });
});

describe("the keyspace publishes the keys a committed write touched to the process's hub", () => {
  const published = <A, E>(program: (ks: Awaited<ReturnType<typeof opened>>) => Effect.Effect<A, E>) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const hub = yield* StoreWrites;
          assert.ok(hub, 'a hub is provided');
          const sub = yield* PubSub.subscribe(hub);
          const ks = yield* Effect.promise(() => opened());
          yield* Effect.exit(program(ks));
          return yield* PubSub.takeBetween(sub, 0, 100);
        }).pipe(Effect.provide(storeWritesLayer())),
      ),
    );
  const opened = () => Effect.runPromise(keyspaceAt(fileOf()));

  test('a body publishes each key it wrote', async () => {
    assert.deepEqual(await published((ks) => putCatalog(ks, 'a', '1')), ['/registry/catalogs/a']);
    assert.deepEqual(
      await published((ks) =>
        ks.within((tx) =>
          Effect.gen(function* () {
            yield* catalog(tx, 'a', '1');
            yield* tx.docWrite('/registry/access/f', create('2'));
          }),
        ),
      ),
      ['/registry/catalogs/a', '/registry/access/f'],
    );
  });

  test('a write refused and a body that fails after a write publish nothing', async () => {
    assert.deepEqual(
      await published((ks) =>
        Effect.gen(function* () {
          yield* putCatalog(ks, 'a', '1');
          return yield* putCatalog(ks, 'a', 'again');
        }),
      ),
      ['/registry/catalogs/a'],
      'only the first, which committed',
    );
    assert.deepEqual(
      await published((ks) =>
        ks.within((tx) =>
          Effect.gen(function* () {
            yield* catalog(tx, 'a', '1');
            return yield* Effect.fail('the body failed');
          }),
        ),
      ),
      [],
    );
  });

  test('with no hub provided, a write is as it was', async () => {
    const ks = await opened();
    assert.equal((await Effect.runPromise(putCatalog(ks, 'a', '1'))).name, 'a');
  });
});

describe('a copy of the file', () => {
  test('copyTo copies what the keyspace holds, and refuses a file that is there', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    await Effect.runPromise(putCatalog(ks, 'a', '1'));
    const copy = path.join(path.dirname(file), 'state.db.copy');
    assert.equal(await Effect.runPromise(ks.copyTo(copy)), true);
    await Effect.runPromise(putCatalog(ks, 'b', '2'));
    assert.equal(await Effect.runPromise(ks.copyTo(copy)), false, 'a copy that is there is never written over');
    const held = await Effect.runPromise(keyspaceAt(copy));
    assert.equal(await Effect.runPromise(catalogDoc(held, 'a')), '1');
    assert.equal(await Effect.runPromise(catalogDoc(held, 'b')), undefined, 'the copy holds the keyspace as it was copied');
  });
});

describe('the factories, the frozen store, the conversion marks and the definition index are rows of tables', () => {
  test('a row is written on the store counter, its change logged, and a stale write is refused', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    const first = await Effect.runPromise(ks.docWrite('/registry/access/acme', create('one')));
    assert.deepEqual([first.key, first.value, first.revision], ['/registry/access/acme', 'one', 1]);
    const second = await Effect.runPromise(ks.docWrite('/registry/access/acme', update('two', first.revision)));
    assert.equal(second.revision, 2);
    assert.equal(second.createRevision, 1);
    assert.deepEqual(await answered(ks.docWrite('/registry/access/acme', update('three', first.revision))), { refused: 'stale' });
    assert.deepEqual((await Effect.runPromise(ks.docGet('/registry/access/acme')))?.value, 'two');
    assert.deepEqual(
      raw(file, "SELECT revision, kind, name, deleted FROM changes WHERE kind = 'access' ORDER BY revision").map((r) => ({ ...r })),
      [
        { revision: 1, kind: 'access', name: 'acme', deleted: 0 },
        { revision: 2, kind: 'access', name: 'acme', deleted: 0 },
      ],
    );
    const listed = await Effect.runPromise(ks.docList('access'));
    assert.deepEqual([listed.records.map((r) => r.key), listed.revision], [['/registry/access/acme'], 2]);
    await Effect.runPromise(ks.docWrite('/registry/access/acme', remove));
    assert.equal(await Effect.runPromise(ks.docGet('/registry/access/acme')), undefined);
  });

  test('a list of the rows under a prefix of a table is a range over its primary key, not a read of every row', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    for (const scope of ['_library', 'acme', 'zed'])
      for (const kind of ['agent', 'skill'])
        for (let n = 0; n < 5; n++) await Effect.runPromise(ks.docWrite(`/registry/definitions/${scope}/${kind}/n${n}`, create('d')));
    const listed = await Effect.runPromise(ks.docList('definitions', 'acme/agent/'));
    assert.deepEqual(
      listed.records.map((r) => r.key),
      [0, 1, 2, 3, 4].map((n) => `/registry/definitions/acme/agent/n${n}`),
    );
    const plan = raw(file, `EXPLAIN QUERY PLAN ${DOC_RANGE_SQL('definitions')}`, ['acme/agent/', 'acme/agent0']).map((r) =>
      String(r.detail),
    );
    assert.ok(
      plan.every((line) => line.includes('SEARCH') && line.includes('sqlite_autoindex_definitions_1')),
      plan.join('; '),
    );
  });

  test('a token is read by its digest or its task, a standing token likewise, a sweep page by task and a subject by its index, none by scan', async () => {
    const file = fileOf();
    await Effect.runPromise(keyspaceAt(file));
    const plan = (text: string, params: readonly (string | number)[]) =>
      raw(file, `EXPLAIN QUERY PLAN ${text}`, params).map((r) => String(r.detail));
    const searches = (lines: readonly string[], index: string) =>
      lines.every((line) => !line.startsWith('SCAN') || line.includes('COVERING INDEX')) &&
      lines.some((line) => line.includes('SEARCH') && line.includes(index));
    assert.ok(searches(plan(SESSION_TOKEN_SQL, ['d']), 'sqlite_autoindex_session_tokens_1'), plan(SESSION_TOKEN_SQL, ['d']).join('; '));
    assert.ok(searches(plan(STANDING_TOKEN_SQL, ['d']), 'sqlite_autoindex_standing_tokens_1'), plan(STANDING_TOKEN_SQL, ['d']).join('; '));
    assert.ok(searches(plan(SESSION_PAGE_SQL, ['', 200]), 'session_tokens_task_index'), plan(SESSION_PAGE_SQL, ['', 200]).join('; '));
    assert.ok(searches(plan(SESSION_TASK_SQL, ['t']), 'session_tokens_task_index'), plan(SESSION_TASK_SQL, ['t']).join('; '));
    const naming = plan(BINDINGS_NAMING_SQL('role_bindings', 'RoleBinding', true), ['User', 'ops']);
    assert.ok(
      naming.some((line) => line.includes('binding_subjects_subject_index')),
      naming.join('; '),
    );
  });

  test('the row a key names is the inverse of the key a row is published under', () => {
    assert.deepEqual(tableRowOf('/registry/frozen/abc'), { table: 'frozen', namespace: '', name: 'abc' });
    assert.deepEqual(tableRowOf('/registry/files/acme/file_a'), { table: 'files', namespace: 'acme', name: 'file_a' });
    assert.equal(tableRowOf('/registry/runs/a'), undefined);
    assert.equal(tableRowOf('/registry/files/acme'), undefined);
  });
});
