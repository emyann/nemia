/**
 * What the keyspace's I/O holds that no law of its contract can (`contracts/keyspace.contract.ts` proves the decisions): a transaction
 * changes all of its records or none; a write that was answered is on disk (write-ahead log, `synchronous=FULL`, read again after its
 * client closed); two clients writing one key from one revision write it once; Kine's unique index refuses a second row after one
 * revision; a watch from a revision and a compaction answer rows, `gone` and `ahead`; a list answers live keys at its revision; a pointer
 * never dangles, judged in the write's transaction and kept through a compaction. And the table's migrations: applied once, what a file
 * lacks applied, a file a newer release wrote refused `Invalid` and left as it was.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, PubSub, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { storeWritesLayer, StoreWrites } from '../pace/pace.store.ts';
import { STEPS_CONVERTED_KEY } from '../frozen/frozen-keys.ts';
import { shrunkOnce } from './compact.verb.ts';
import { KEYSPACE_MIGRATIONS, KEYSPACE_SCHEMA, keyspaceAt, keyspaceIn, type KeyWriteOf } from './keyspace.store.ts';
import { DOC_TABLES, ROW_TABLES, tableRowOf } from './keyspace.ts';
import { BINDINGS_NAMING_SQL, SESSION_PAGE_SQL, SESSION_TOKEN_SQL, STANDING_TOKEN_SQL } from './access-tables.store.ts';
import { DOC_RANGE_SQL } from './tables.store.ts';

/** A fresh keyspace file of its own. */
const fileOf = () => path.join(scratch('wf-keyspace-'), 'db', 'state.db');

/** A write that makes its key. */
const create = (value: string) => ({ verb: 'create', expected: null, value }) satisfies KeyWriteOf;

/** A write that changes its key from `expected`, or overwrites where it is null. */
const update = (value: string, expected: number | null) => ({ verb: 'update', expected, value }) satisfies KeyWriteOf;

/** A write that makes its key, its record pointing to `points`. */
const pointing = (value: string, points: readonly string[]) => ({ verb: 'create', expected: null, value, points }) satisfies KeyWriteOf;

/** A write that deletes its key, whatever its revision. */
const remove = { verb: 'delete', expected: null, value: '' } satisfies KeyWriteOf;

/** What an Effect answered, or the tag of what it failed with. */
/** What a refusal of the keyspace carries: its tag, why, and the key at fault for a pointer's. */
type Refused = { readonly _tag: string; readonly refusal?: string; readonly pointer?: string | null };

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

/** The file `file` read raw, outside the keyspace: what `sql` answers. */
function raw(file: string, sql: string, params: readonly (string | number)[] = []) {
  const db = new DatabaseSync(file);
  try {
    return db.prepare(sql).all(...params);
  } finally {
    db.close();
  }
}

describe('the keyspace on disk', () => {
  test('a transaction body that wrote two keys and then is refused leaves the head and both keys as they were', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(ks.write('/registry/w/a', create('1')));
    const head = await Effect.runPromise(ks.head);
    const done = await answered(
      ks.within((tx) =>
        Effect.gen(function* () {
          yield* tx.write('/registry/w/b', create('b'));
          yield* tx.write('/registry/w/a', update('2', a.revision));
          return yield* tx.write('/registry/w/a', update('3', a.revision));
        }),
      ),
    );
    assert.deepEqual(done, { refused: 'stale' });
    assert.equal(await Effect.runPromise(ks.head), head);
    assert.equal(await Effect.runPromise(ks.get('/registry/w/b')), undefined);
    assert.equal((await Effect.runPromise(ks.get('/registry/w/a')))?.value, '1');
  });

  test('a transaction body reads its own writes before it commits', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const seen = await Effect.runPromise(
      ks.within((tx) =>
        Effect.gen(function* () {
          yield* tx.write('/registry/r/a', create('one'));
          return { got: yield* tx.get('/registry/r/a'), listed: yield* tx.list('/registry/r/') };
        }),
      ),
    );
    assert.equal(seen.got?.value, 'one');
    assert.deepEqual(
      seen.listed.map((r) => r.key),
      ['/registry/r/a'],
    );
  });

  test('the revisions under a prefix are each live key at its latest revision, a deleted key left out', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(ks.write('/p/a', create('1')));
    const a2 = await Effect.runPromise(ks.write('/p/a', update('2', a.revision)));
    const b = await Effect.runPromise(ks.write('/p/b', create('1')));
    await Effect.runPromise(ks.write('/p/b', { verb: 'delete', expected: b.revision, value: '' }));
    await Effect.runPromise(ks.write('/q/c', create('1')));
    assert.deepEqual([...(await Effect.runPromise(ks.revisions('/p/')))], [['/p/a', a2.revision]]);
  });

  test('a transaction whose second write is stale writes neither, and the head stays where it was', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(ks.write('/registry/t/a', create('1')));
    await Effect.runPromise(ks.write('/registry/t/a', update('2', a.revision)));
    const head = await Effect.runPromise(ks.head);
    const txn = await answered(
      ks.txn([
        ['/registry/t/b', create('b')],
        ['/registry/t/a', update('3', a.revision)],
      ]),
    );
    assert.deepEqual(txn, { refused: 'stale' });
    assert.equal(await Effect.runPromise(ks.head), head);
    assert.equal(await Effect.runPromise(ks.get('/registry/t/b')), undefined);
  });

  test("a transaction's records take consecutive revisions, committed together", async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const head = await Effect.runPromise(ks.head);
    const rows = await Effect.runPromise(
      ks.txn([
        ['/registry/t/a', create('a')],
        ['/registry/t/b', create('b')],
      ]),
    );
    assert.deepEqual(
      rows.map((r) => r.revision),
      [head + 1, head + 2],
    );
  });

  test('the file is in write-ahead-log mode and writes synchronously in full, and a write answered is read after its client closed', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    assert.deepEqual(await Effect.runPromise(ks.settings), { journal: 'wal', synchronous: 2 });
    await Effect.runPromise(ks.write('/registry/t/a', create('kept')));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    const again = Scope.makeUnsafe();
    const reopened = await Effect.runPromise(keyspaceIn(file, again));
    assert.equal((await Effect.runPromise(reopened.get('/registry/t/a')))?.value, 'kept');
    await Effect.runPromise(Scope.close(again, Exit.void));
  });

  test('two clients of one file writing a key from the same revision: the first is written, the second refused stale', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const one = await Effect.runPromise(keyspaceIn(file, scope));
    const two = await Effect.runPromise(keyspaceIn(file, scope));
    const made = await Effect.runPromise(one.write('/registry/t/a', create('0')));
    const first = await answered(one.write('/registry/t/a', update('1', made.revision)));
    const second = await answered(two.write('/registry/t/a', update('2', made.revision)));
    assert.deepEqual([typeof first === 'object' && 'revision' in first, second], [true, { refused: 'stale' }]);
    assert.equal((await Effect.runPromise(two.get('/registry/t/a')))?.value, '1');
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });

  test('fibers of one process writing a key from the same revision at once: one is written, the other refused stale', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const made = await Effect.runPromise(ks.write('/registry/t/a', create('0')));
    const answers = await Promise.all([
      answered(ks.write('/registry/t/a', update('1', made.revision))),
      answered(ks.write('/registry/t/a', update('2', made.revision))),
    ]);
    assert.deepEqual(
      answers.filter((a) => 'refused' in a),
      [{ refused: 'stale' }],
    );
  });

  test("REFUSED by Kine's unique index: a second row following one revision of a key", async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    const made = await Effect.runPromise(ks.write('/registry/t/a', create('0')));
    await Effect.runPromise(ks.write('/registry/t/a', update('1', made.revision)));
    assert.throws(
      () =>
        raw(
          file,
          `INSERT INTO kine (name, created, deleted, create_revision, prev_revision, lease, value, old_value) VALUES ('/registry/t/a', 0, 0, ${made.revision}, ${made.revision}, 0, '2', '1')`,
        ),
      /UNIQUE/,
    );
  });

  test('a list answers the live keys under its prefix, by key, no tombstone, at the revision it read, and its keys alone the same keys', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(ks.write('/registry/t/b', create('b')));
    await Effect.runPromise(ks.write('/registry/t/a', create('a')));
    await Effect.runPromise(ks.write('/registry/t/c', create('c')));
    await Effect.runPromise(ks.write('/registry/u/x', create('x')));
    await Effect.runPromise(ks.write('/registry/t/c', { verb: 'delete', expected: null, value: '' }));
    const { records, revision } = await Effect.runPromise(ks.list('/registry/t/'));
    assert.deepEqual(
      records.map((r) => [r.key, r.value]),
      [
        ['/registry/t/a', 'a'],
        ['/registry/t/b', 'b'],
      ],
    );
    assert.equal(revision, await Effect.runPromise(ks.head));
    assert.deepEqual(await Effect.runPromise(ks.keys('/registry/t/')), ['/registry/t/a', '/registry/t/b']);
  });

  test('a watch replays every change after its revision; past a compaction it is gone, past the head ahead', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(ks.write('/registry/t/a', create('1')));
    const b = await Effect.runPromise(ks.write('/registry/t/a', update('2', a.revision)));
    await Effect.runPromise(ks.write('/registry/t/a', { verb: 'delete', expected: b.revision, value: '' }));
    const head = await Effect.runPromise(ks.head);
    const since = await Effect.runPromise(ks.since(a.revision, '/registry/t/'));
    assert.deepEqual('changes' in since ? since.changes.map((c) => [c.revision, c.deleted]) : since, [
      [b.revision, false],
      [head, true],
    ]);
    assert.deepEqual(await Effect.runPromise(ks.since(head + 1, '/registry/t/')), { refused: 'ahead' });
    await Effect.runPromise(ks.compact(WINDOW, T0));
    assert.equal(await Effect.runPromise(ks.compact(WINDOW, T0 + WINDOW + 1)), head);
    assert.deepEqual(await Effect.runPromise(ks.since(0, '/registry/t/')), { refused: 'gone' });
    assert.deepEqual(await Effect.runPromise(ks.since(head, '/registry/t/')), { changes: [], head });
  });

  test('a key removed is counted at the revision that removed it by `touched`, and is no live key of `revisions`', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(ks.write('/registry/t/a', create('1')));
    const gone = await Effect.runPromise(ks.write('/registry/t/a', { verb: 'delete', expected: a.revision, value: '' }));
    assert.deepEqual([...(await Effect.runPromise(ks.revisions('/registry/t/')))], []);
    assert.deepEqual([...(await Effect.runPromise(ks.touched('/registry/t/')))], [['/registry/t/a', gone.revision]]);
  });

  test('`before` reads the value a changed key held as of a revision: a removed one at its last value, a key made after at none', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const a = await Effect.runPromise(ks.write('/registry/t/a', create('one')));
    const c = await Effect.runPromise(ks.write('/registry/t/c', create('stays')));
    const b = await Effect.runPromise(ks.write('/registry/t/b', create('two')));
    await Effect.runPromise(ks.write('/registry/t/a', update('uno', a.revision)));
    await Effect.runPromise(ks.write('/registry/t/b', { verb: 'delete', expected: b.revision, value: '' }));
    await Effect.runPromise(ks.write('/registry/t/d', create('late')));
    const atB = await Effect.runPromise(ks.before(b.revision, '/registry/t/'));
    assert.deepEqual(
      [...atB],
      [
        ['/registry/t/a', 'one'],
        ['/registry/t/b', 'two'],
      ],
    );
    const atC = await Effect.runPromise(ks.before(c.revision, '/registry/t/'));
    assert.deepEqual([...atC], [['/registry/t/a', 'one']]);
  });

  test('a compaction keeps what the last sweep of at least the window ago had not seen', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    const a = await Effect.runPromise(ks.write('/registry/t/a', create('1')));
    await Effect.runPromise(ks.write('/registry/t/a', update('2', a.revision)));
    const seen = await Effect.runPromise(ks.head);
    assert.equal(await Effect.runPromise(ks.compact(WINDOW, T0)), 0);
    await Effect.runPromise(ks.write('/registry/t/b', create('3')));
    assert.equal(await Effect.runPromise(ks.compact(WINDOW, T0 + WINDOW - 1)), 0);
    const head = await Effect.runPromise(ks.head);
    const later = await Effect.runPromise(ks.compact(WINDOW, T0 + WINDOW + 1));
    assert.equal(later, seen);
    const resumed = await Effect.runPromise(ks.since(seen, '/registry/t/'));
    assert.deepEqual('changes' in resumed ? resumed.changes.map((c) => c.revision) : resumed, [head]);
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
  const FILE = '/registry/blobs/acme/file_a';
  const CARD = '/registry/cards/acme/one';

  test('REFUSED dangling: a record that points to a key never written, the head unchanged and nothing listed', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const head = await Effect.runPromise(ks.head);
    assert.deepEqual(await answered(ks.write(CARD, pointing('c', [FILE]))), { refused: 'dangling', pointer: FILE });
    assert.equal(await Effect.runPromise(ks.head), head);
    assert.deepEqual(await Effect.runPromise(ks.keys('/registry/')), []);
  });

  test('REFUSED dangling: a record that points to a key deleted', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(ks.write(FILE, create('f')));
    await Effect.runPromise(ks.write(FILE, remove));
    assert.deepEqual(await answered(ks.write(CARD, pointing('c', [FILE]))), { refused: 'dangling', pointer: FILE });
  });

  test('REFUSED referenced: the delete of a key a live record points to, and the key still listed', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(ks.write(FILE, create('f')));
    await Effect.runPromise(ks.write(CARD, pointing('c', [FILE])));
    assert.deepEqual(await answered(ks.write(FILE, remove)), { refused: 'referenced', pointer: CARD });
    assert.deepEqual(await Effect.runPromise(ks.keys('/registry/blobs/')), [FILE]);
  });

  test('a transaction that makes the key, then the record that points to it, is written', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const rows = await Effect.runPromise(
      ks.txn([
        [FILE, create('f')],
        [CARD, pointing('c', [FILE])],
      ]),
    );
    assert.equal(rows.length, 2);
  });

  test('a transaction whose second write dangles writes neither', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const txn = await answered(
      ks.txn([
        [FILE, create('f')],
        [CARD, pointing('c', [FILE, '/registry/blobs/acme/file_b'])],
      ]),
    );
    assert.deepEqual(txn, { refused: 'dangling', pointer: '/registry/blobs/acme/file_b' });
    assert.equal(await Effect.runPromise(ks.get(FILE)), undefined);
  });

  test('an update that points elsewhere frees the key it pointed to; a delete of the record frees its own', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    const other = '/registry/blobs/acme/file_b';
    await Effect.runPromise(ks.write(FILE, create('f')));
    await Effect.runPromise(ks.write(other, create('g')));
    const card = await Effect.runPromise(ks.write(CARD, pointing('c', [FILE])));
    await Effect.runPromise(ks.write(CARD, { verb: 'update', expected: card.revision, value: 'c2', points: [other] }));
    await Effect.runPromise(ks.write(FILE, remove));
    assert.deepEqual(await answered(ks.write(other, remove)), { refused: 'referenced', pointer: CARD });
    await Effect.runPromise(ks.write(CARD, remove));
    await Effect.runPromise(ks.write(other, remove));
    assert.deepEqual(await Effect.runPromise(ks.keys('/registry/')), []);
  });

  test('an update that names no points keeps none: it frees what the record pointed to', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(ks.write(FILE, create('f')));
    const card = await Effect.runPromise(ks.write(CARD, pointing('c', [FILE])));
    await Effect.runPromise(ks.write(CARD, update('c2', card.revision)));
    await Effect.runPromise(ks.write(FILE, remove));
  });

  test('a compaction keeps the pointers of the live records', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(ks.write(FILE, create('f')));
    const card = await Effect.runPromise(ks.write(CARD, pointing('c', [FILE])));
    await Effect.runPromise(ks.write(CARD, { verb: 'update', expected: card.revision, value: 'c2', points: [FILE] }));
    await Effect.runPromise(ks.compact(0, T0));
    await Effect.runPromise(ks.compact(0, T0 + 1));
    assert.deepEqual(await answered(ks.write(FILE, remove)), { refused: 'referenced', pointer: CARD });
  });
});

/** The tables the migration `0012_access` makes: the four of access control (the first four) and what hangs from or sits beside them. */
const ACCESS_TABLES = [
  'roles',
  'cluster_roles',
  'role_bindings',
  'cluster_role_bindings',
  'binding_subjects',
  'session_tokens',
  'standing_tokens',
  'ungranted_calls',
];

/** What the migrations after `first` made, dropped from `file` with their records, as a file of an older release holds it. */
function unmigrated(file: string, first: number) {
  raw(file, `DELETE FROM effect_sql_migrations WHERE migration_id > ${first}`);
  const made: Record<number, readonly string[]> = {
    2: ['kine_pointers'],
    3: ['kine_sweeps'],
    4: ['store_revision', 'changes', 'kind_moves'],
    5: ['files'],
    6: ['proposal_objects', 'proposals'],
    7: [...DOC_TABLES],
    8: ['runs', 'run_asks', 'run_said', 'run_children', 'card_claims', 'run_forgetting', 'labels'],
    9: ['tries', 'checks', 'run_facts'],
    10: ['card_files', 'cards', 'card_tries', 'subscriptions', 'deliveries', 'catalogs', 'audit_events'],
    11: ['feed_imports', 'feed'],
    12: ACCESS_TABLES,
  };
  if (first >= 4 && first < 12)
    raw(
      file,
      `DELETE FROM kind_moves WHERE kind IN (${ACCESS_TABLES.slice(0, 4)
        .map((t) => `'${t}'`)
        .join(', ')})`,
    );
  if (first >= 4 && first < 10) {
    raw(file, 'ALTER TABLE changes DROP COLUMN was');
    raw(file, `DELETE FROM kind_moves WHERE kind IN (${ROW_TABLES.map((t) => `'${t}'`).join(', ')})`);
  }
  for (const [id, tables] of Object.entries(made).reverse())
    if (Number(id) > first) for (const table of tables) raw(file, `DROP TABLE IF EXISTS ${table}`);
  if (first >= 4 && first < 7) raw(file, `DELETE FROM kind_moves WHERE kind IN (${DOC_TABLES.map((t) => `'${t}'`).join(', ')})`);
  if (first >= 4 && first < 8) raw(file, "DELETE FROM kind_moves WHERE kind IN ('runs', 'card_claims', 'run_forgetting')");
  if (first < 3) raw(file, 'DROP TABLE IF EXISTS sweeps');
  else if (first < 4) raw(file, 'ALTER TABLE sweeps RENAME TO kine_sweeps');
}

describe("the keyspace's table, migrated by Effect's Migrator", () => {
  test('a new file records every migration of the code, once, however many clients open it', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(keyspaceIn(file, scope));
    assert.deepEqual(
      raw(file, 'SELECT migration_id FROM effect_sql_migrations ORDER BY migration_id').map((r) => r.migration_id),
      Object.keys(KEYSPACE_MIGRATIONS).map((key) => Number.parseInt(key, 10)),
    );
    assert.equal(KEYSPACE_SCHEMA, Object.keys(KEYSPACE_MIGRATIONS).length);
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });

  test('a file that recorded none of them is given what it lacks', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    unmigrated(file, 0);
    raw(file, 'DROP TABLE kine');
    const again = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, again));
    await Effect.runPromise(ks.write('/registry/t/a', create('a')));
    assert.equal(raw(file, 'SELECT migration_id FROM effect_sql_migrations').length, KEYSPACE_SCHEMA);
    await Effect.runPromise(Scope.close(again, Exit.void));
  });

  test('a file that recorded only the first migration is given the pointers, its records still read', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(ks.write('/registry/t/a', create('a')));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    unmigrated(file, 1);
    const again = Scope.makeUnsafe();
    const reopened = await Effect.runPromise(keyspaceIn(file, again));
    assert.equal((await Effect.runPromise(reopened.get('/registry/t/a')))?.value, 'a');
    await Effect.runPromise(reopened.write('/registry/t/b', pointing('b', ['/registry/t/a'])));
    assert.deepEqual(
      raw(file, 'SELECT name, target FROM kine_pointers').map((row) => ({ ...row })),
      [{ name: '/registry/t/b', target: '/registry/t/a' }],
    );
    await Effect.runPromise(Scope.close(again, Exit.void));
  });

  test('a file of an older release is given the counter seeded from Kine, its compacted revision taken from the compact row, and its Files made rows', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(ks.write('/registry/t/a', create('a')));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    unmigrated(file, 3);
    raw(
      file,
      "INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value) VALUES (0, 'compact_rev_key', 0, 0, 0, 3, 0, '', '')",
    );
    const doc = JSON.stringify({
      id: 'file_a',
      name: 'a.txt',
      mediaType: 'text/plain',
      size: 3,
      digest: 'sha256:00',
      createdAt: '2026-11-01T00:00:00.000Z',
    });
    for (const [id, prev, createRevision] of [
      [5, 0, 5],
      [7, 5, 5],
    ] as const)
      raw(
        file,
        `INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value) VALUES (${id}, '/registry/files/acme/file_a', ${prev === 0 ? 1 : 0}, 0, ${createRevision}, ${prev}, 0, '${doc}', '')`,
      );
    const again = Scope.makeUnsafe();
    const reopened = await Effect.runPromise(keyspaceIn(file, again));
    assert.deepEqual(
      raw(file, 'SELECT head, compacted FROM store_revision').map((r) => ({ ...r })),
      [{ head: 7, compacted: 3 }],
    );
    assert.equal(await Effect.runPromise(reopened.head), 7);
    assert.equal(await Effect.runPromise(reopened.compacted), 3);
    assert.deepEqual(raw(file, "SELECT name FROM kine WHERE name LIKE '/registry/files/%' OR name = 'compact_rev_key'"), []);
    assert.deepEqual(
      raw(file, 'SELECT namespace, name, revision, created_revision, digest, size FROM files').map((r) => ({ ...r })),
      [{ namespace: 'acme', name: 'file_a', revision: 7, created_revision: 5, digest: 'sha256:00', size: 3 }],
    );
    assert.deepEqual(
      raw(file, 'SELECT kind FROM kind_moves ORDER BY kind').map((r) => r.kind),
      [
        'access',
        'applied',
        'card_claims',
        'card_tries',
        'cards',
        'catalogs',
        'cluster_role_bindings',
        'cluster_roles',
        'conversions',
        'definitions',
        'deliveries',
        'factories',
        'files',
        'frozen',
        'proposals',
        'role_bindings',
        'roles',
        'run_forgetting',
        'runs',
        'servers',
        'subscriptions',
      ],
    );
    await Effect.runPromise(Scope.close(again, Exit.void));
  });

  const kineRow = (file: string, id: number, name: string, value: string, life: { prev?: number; create?: number; deleted?: true } = {}) =>
    raw(
      file,
      `INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value) VALUES (${id}, '${name}', ${life.prev === undefined ? 1 : 0}, ${life.deleted === true ? 1 : 0}, ${life.create ?? id}, ${life.prev ?? 0}, 0, '${value}', '')`,
    );

  test('a file of the release before the factories moved is given their tables, each row at its revision, the revisions ledger gone', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    unmigrated(file, 6);
    kineRow(file, 10, '/registry/factories/acme', 'v1');
    kineRow(file, 11, '/registry/factories/acme', 'v2', { prev: 10, create: 10 });
    kineRow(file, 12, '/registry/factories/gone', 'x');
    kineRow(file, 13, '/registry/factories/gone', 'x', { prev: 12, create: 12, deleted: true });
    kineRow(file, 14, '/registry/access/acme', 'a');
    kineRow(file, 15, '/registry/servers/default', 's');
    kineRow(file, 16, '/registry/applied/acme', 'p');
    kineRow(file, 17, '/registry/frozen/abc', 'f');
    kineRow(file, 18, '/registry/conversions/steps', 'c');
    kineRow(file, 19, '/registry/definitions/_library/agent/coder', 'd');
    kineRow(file, 20, '/registry/revisions/workflow/x', '{}');
    kineRow(file, 21, '/registry/runs/r', 'run');
    raw(file, "INSERT INTO kine_pointers (name, target) VALUES ('/registry/runs/r', '/registry/frozen/abc')");
    raw(file, 'UPDATE store_revision SET head = 21');
    const again = Scope.makeUnsafe();
    const reopened = await Effect.runPromise(keyspaceIn(file, again));
    const rows = (table: string) =>
      raw(file, `SELECT namespace, name, revision, created_revision, doc FROM ${table} ORDER BY name`).map((r) => ({ ...r }));
    assert.deepEqual(rows('factories'), [{ namespace: '', name: 'acme', revision: 11, created_revision: 10, doc: 'v2' }]);
    assert.deepEqual(rows('access'), [{ namespace: '', name: 'acme', revision: 14, created_revision: 14, doc: 'a' }]);
    assert.deepEqual(rows('servers'), [{ namespace: '', name: 'default', revision: 15, created_revision: 15, doc: 's' }]);
    assert.deepEqual(rows('applied'), [{ namespace: '', name: 'acme', revision: 16, created_revision: 16, doc: 'p' }]);
    assert.deepEqual(rows('frozen'), [{ namespace: '', name: 'abc', revision: 17, created_revision: 17, doc: 'f' }]);
    assert.deepEqual(rows('conversions'), [{ namespace: '', name: 'steps', revision: 18, created_revision: 18, doc: 'c' }]);
    assert.deepEqual(rows('definitions'), [{ namespace: '', name: '_library/agent/coder', revision: 19, created_revision: 19, doc: 'd' }]);
    assert.deepEqual(
      raw(file, 'SELECT name FROM kine ORDER BY id').map((r) => r.name),
      ['/registry/runs/r'],
      'Kine holds no key of a moved table, nor of the revisions ledger',
    );
    assert.deepEqual(
      raw(file, 'SELECT name, target FROM kine_pointers').map((r) => ({ ...r })),
      [{ name: '/registry/runs/r', target: '/registry/frozen/abc' }],
      'a run still points to its frozen content, which is a row now',
    );
    assert.deepEqual(
      raw(file, "SELECT kind, revision FROM kind_moves WHERE kind IN ('factories', 'definitions') ORDER BY kind").map((r) => ({ ...r })),
      [
        { kind: 'definitions', revision: 21 },
        { kind: 'factories', revision: 21 },
      ],
    );
    assert.equal(await Effect.runPromise(reopened.head), 21, 'the head stands');
    assert.equal((await Effect.runPromise(reopened.docGet('/registry/factories/acme')))?.revision, 11);
    await Effect.runPromise(Scope.close(again, Exit.void));
    const third = Scope.makeUnsafe();
    const once = await Effect.runPromise(keyspaceIn(file, third));
    assert.equal(await Effect.runPromise(once.head), 21, 'a second open writes nothing');
    await Effect.runPromise(Scope.close(third, Exit.void));
  });

  test('a file at the tries migration is given cards, tries, subscriptions, deliveries, catalogs and audit entries as rows, every revision kept', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    unmigrated(file, 9);
    raw(file, 'UPDATE store_revision SET head = 20');
    raw(
      file,
      "INSERT INTO files (namespace, name, revision, created_revision, digest, size, created_at, doc) VALUES ('acme', 'file_a', 2, 2, 'd', 1, '', '{}')",
    );
    const entry = JSON.stringify({ auditID: 'a1', requestReceivedTimestamp: '2026-12-01T10:00:00.000Z', user: { username: 'alice' } });
    const kine = (id: number, name: string, value: string, createRevision: number, prev = 0, deleted = 0) =>
      raw(
        file,
        `INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value) VALUES (${id}, '${name}', ${prev === 0 ? 1 : 0}, ${deleted}, ${createRevision}, ${prev}, 0, '${value}', '')`,
      );
    kine(3, '/registry/cards/one', '{"text":"a","filedAt":"2026-12-01T00:00:00.000Z"}', 3);
    kine(5, '/registry/cards/one', '{"text":"b","filedAt":"2026-12-01T00:00:00.000Z"}', 3, 3);
    kine(6, '/registry/cards/gone', '{"text":"c","filedAt":"x"}', 6);
    kine(8, '/registry/cards/gone', '', 6, 6, 1);
    kine(9, '/registry/cardtries/one', '{"at":"t"}', 9);
    kine(10, '/registry/subscriptions/mill', '{"task":"t"}', 10);
    kine(11, '/registry/deliveries/mill', '{"cursor":1}', 11);
    kine(12, '/registry/catalogs/box', '{"since":"s"}', 12);
    kine(13, '/registry/auditevents/2026-12-01/2026-12-01T10:00:00.000Z-a1', entry, 13);
    kine(14, '/registry/t/kept', 'k', 14);
    raw(file, "INSERT INTO kine_pointers (name, target) VALUES ('/registry/cards/one', '/registry/files/acme/file_a')");
    const again = Scope.makeUnsafe();
    const reopened = await Effect.runPromise(keyspaceIn(file, again));
    const at = (table: string) =>
      raw(file, `SELECT namespace, name, revision, created_revision FROM ${table} ORDER BY name`).map((r) => ({ ...r }));
    assert.deepEqual(at('cards'), [{ namespace: '', name: 'one', revision: 5, created_revision: 3 }]);
    assert.deepEqual(
      raw(file, 'SELECT filed_at FROM cards').map((r) => r.filed_at),
      ['2026-12-01T00:00:00.000Z'],
    );
    assert.deepEqual(at('card_tries'), [{ namespace: '', name: 'one', revision: 9, created_revision: 9 }]);
    assert.deepEqual(at('subscriptions'), [{ namespace: '', name: 'mill', revision: 10, created_revision: 10 }]);
    assert.deepEqual(at('deliveries'), [{ namespace: '', name: 'mill', revision: 11, created_revision: 11 }]);
    assert.deepEqual(at('catalogs'), [{ namespace: '', name: 'box', revision: 12, created_revision: 12 }]);
    assert.deepEqual(
      raw(file, 'SELECT card, namespace, file FROM card_files').map((r) => ({ ...r })),
      [{ card: 'one', namespace: 'acme', file: 'file_a' }],
    );
    assert.deepEqual(
      raw(file, 'SELECT day, received_at, audit_id, username FROM audit_events').map((r) => ({ ...r })),
      [{ day: '2026-12-01', received_at: '2026-12-01T10:00:00.000Z', audit_id: 'a1', username: 'alice' }],
    );
    assert.deepEqual(
      raw(file, 'SELECT name FROM kine ORDER BY id').map((r) => r.name),
      ['/registry/t/kept'],
      'nothing of the six prefixes is left in Kine, and the other keys are untouched',
    );
    assert.deepEqual(raw(file, 'SELECT name FROM kine_pointers'), []);
    assert.deepEqual(
      raw(file, `SELECT kind FROM kind_moves WHERE kind IN (${ROW_TABLES.map((t) => `'${t}'`).join(', ')}) ORDER BY kind`).map(
        (r) => r.kind,
      ),
      ['card_tries', 'cards', 'catalogs', 'deliveries', 'subscriptions'],
    );
    assert.equal(await Effect.runPromise(reopened.head), 20);
    await Effect.runPromise(Scope.close(again, Exit.void));
  });

  test('a file at the cards migration is given access control, tokens and the calls no role granted as rows, access control at its revisions', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    unmigrated(file, 10);
    raw(file, 'UPDATE store_revision SET head = 40');
    const kine = (id: number, name: string, value: string, createRevision: number, prev = 0, deleted = 0) =>
      raw(
        file,
        `INSERT INTO kine (id, name, created, deleted, create_revision, prev_revision, lease, value, old_value) VALUES (${id}, ?, ${prev === 0 ? 1 : 0}, ${deleted}, ${createRevision}, ${prev}, 0, ?, '')`,
        [name, value],
      );
    const held = (spec: unknown, more: object = {}) => JSON.stringify({ since: 's', spec, ...more });
    const rules = { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get'] }] };
    kine(3, '/registry/roles/acme/reader', held(rules), 3);
    kine(4, '/registry/roles/acme/writer', held(rules), 4);
    kine(5, '/registry/roles/acme/gone', held(rules), 5);
    kine(6, '/registry/roles/acme/gone', '', 5, 5, 1);
    kine(7, '/registry/clusterroles/auditor', held(rules), 7);
    const subjects = [
      { kind: 'User', name: 'ops' },
      { kind: 'Agent', name: 'reviewer', namespace: 'acme' },
    ];
    kine(8, '/registry/rolebindings/acme/b', held({ roleRef: { kind: 'Role', name: 'reader' }, subjects }), 8);
    kine(10, '/registry/rolebindings/acme/b', held({ roleRef: { kind: 'Role', name: 'reader' }, subjects }), 8, 8);
    kine(
      11,
      '/registry/clusterrolebindings/sdlc',
      held({ roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [subjects[0]] }, { origin: 'template', factory: 'sdlc' }),
      11,
    );
    kine(12, '/registry/clusterrolebindings/broken', 'not json', 12);
    const session = {
      agent: 'implement',
      holds: 'step',
      factory: 'acme',
      run: 'r-1',
      workflow: 'build',
      step: 'implement',
      attempt: 1,
      task: 't-1',
      asks: true,
    };
    kine(13, `/registry/tokens/${'a'.repeat(64)}`, JSON.stringify(session), 13);
    kine(14, `/registry/tokens/${'b'.repeat(64)}`, 'not a record', 14);
    const standing = { name: 'laptop', createdAt: '2026-11-01T00:00:00.000Z', user: 'ops', mintedBy: 'owner' };
    kine(15, `/registry/persontokens/${'c'.repeat(64)}`, JSON.stringify(standing), 15);
    kine(16, `/registry/persontokens/${'d'.repeat(64)}`, JSON.stringify({ name: 'old', createdAt: '2026-10-01T00:00:00.000Z' }), 16);
    kine(
      17,
      `/registry/persontokens/${'e'.repeat(64)}`,
      JSON.stringify({ name: 'bot', createdAt: '2026-10-01T00:00:00.000Z', holder: { kind: 'agent', agent: 'x' } }),
      17,
    );
    const call = (run: string | null, at: string) =>
      JSON.stringify({
        subject: { holds: 'agent', name: 'implement' },
        factory: 'acme',
        run,
        workflow: null,
        step: null,
        request: { verb: 'get', resource: 'runs', subresource: null, name: null, factory: 'acme', command: null },
        at,
      });
    kine(18, `/registry/ungranted/runs/r-1/${'1'.repeat(32)}`, call('r-1', '2026-12-01T10:00:00.000Z'), 18);
    kine(19, `/registry/ungranted/days/2026-12-02/${'2'.repeat(32)}`, call(null, '2026-12-02T10:00:00.000Z'), 19);
    kine(20, '/registry/levels/acme', '{"level":"edit"}', 20);
    kine(21, '/registry/t/kept', 'k', 21);
    raw(file, "INSERT INTO kine_pointers (name, target) VALUES ('/registry/roles/acme/reader', '/registry/files/acme/none')");
    const again = Scope.makeUnsafe();
    const reopened = await Effect.runPromise(keyspaceIn(file, again));
    const at = (table: string) =>
      raw(file, `SELECT namespace, name, revision, created_revision, origin FROM ${table} ORDER BY namespace, name`).map((r) => ({ ...r }));
    assert.deepEqual(at('roles'), [
      { namespace: 'acme', name: 'reader', revision: 3, created_revision: 3, origin: 'user' },
      { namespace: 'acme', name: 'writer', revision: 4, created_revision: 4, origin: 'user' },
    ]);
    assert.deepEqual(at('cluster_roles'), [{ namespace: '', name: 'auditor', revision: 7, created_revision: 7, origin: 'user' }]);
    assert.deepEqual(at('role_bindings'), [{ namespace: 'acme', name: 'b', revision: 10, created_revision: 8, origin: 'user' }]);
    assert.deepEqual(at('cluster_role_bindings'), [
      { namespace: '', name: 'sdlc', revision: 11, created_revision: 11, origin: 'template' },
    ]);
    assert.deepEqual(
      raw(
        file,
        'SELECT binding_kind, namespace, binding, ord, subject_kind, subject_name, subject_namespace FROM binding_subjects ORDER BY binding_kind, binding, ord',
      ).map((r) => ({ ...r })),
      [
        {
          binding_kind: 'ClusterRoleBinding',
          namespace: '',
          binding: 'sdlc',
          ord: 0,
          subject_kind: 'User',
          subject_name: 'ops',
          subject_namespace: null,
        },
        {
          binding_kind: 'RoleBinding',
          namespace: 'acme',
          binding: 'b',
          ord: 0,
          subject_kind: 'User',
          subject_name: 'ops',
          subject_namespace: null,
        },
        {
          binding_kind: 'RoleBinding',
          namespace: 'acme',
          binding: 'b',
          ord: 1,
          subject_kind: 'Agent',
          subject_name: 'reviewer',
          subject_namespace: 'acme',
        },
      ],
    );
    assert.deepEqual(
      raw(file, 'SELECT digest, task, run, holds, asks FROM session_tokens').map((r) => ({ ...r })),
      [{ digest: 'a'.repeat(64), task: 't-1', run: 'r-1', holds: 'step', asks: 1 }],
      'the record that does not decode is left behind',
    );
    assert.deepEqual(
      raw(file, 'SELECT name, user, minted_by FROM standing_tokens ORDER BY name').map((r) => ({ ...r })),
      [
        { name: 'laptop', user: 'ops', minted_by: 'owner' },
        { name: 'old', user: 'owner', minted_by: 'owner' },
      ],
      "a token of before users with no agent's holder is the owner's; an agent's is left behind",
    );
    assert.deepEqual(
      raw(file, 'SELECT digest, run, day, request_factory FROM ungranted_calls ORDER BY day').map((r) => ({ ...r })),
      [
        { digest: '1'.repeat(32), run: 'r-1', day: '2026-12-01', request_factory: 'acme' },
        { digest: '2'.repeat(32), run: null, day: '2026-12-02', request_factory: 'acme' },
      ],
    );
    assert.deepEqual(
      raw(file, 'SELECT name FROM kine ORDER BY id').map((r) => r.name),
      ['/registry/t/kept'],
      'nothing of the eight prefixes is left in Kine, and the other keys are untouched',
    );
    assert.deepEqual(raw(file, 'SELECT name FROM kine_pointers'), []);
    assert.deepEqual(
      raw(file, "SELECT kind FROM kind_moves WHERE kind LIKE '%role%' ORDER BY kind").map((r) => r.kind),
      ['cluster_role_bindings', 'cluster_roles', 'role_bindings', 'roles'],
    );
    assert.equal(await Effect.runPromise(reopened.head), 40, 'the head is where it was: no row was written through the log');
    await Effect.runPromise(Scope.close(again, Exit.void));
    const third = Scope.makeUnsafe();
    await Effect.runPromise(keyspaceIn(file, third));
    assert.equal(raw(file, 'SELECT COUNT(*) AS n FROM roles')[0]?.n, 2, 'opened again, nothing changes');
    await Effect.runPromise(Scope.close(third, Exit.void));
  });

  test('a change of a table logs the doc the write found: none for a create, the replaced doc for an update, the removed doc for a delete', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    const put = (verb: 'create' | 'update' | 'delete', doc: string) =>
      Effect.runPromise(
        ks.within((tx) => tx.put('catalogs', { verb, namespace: '', name: 'c', expected: null, columns: { doc }, files: [] })),
      );
    await put('create', 'one');
    await put('update', 'two');
    await put('delete', '');
    assert.deepEqual(
      raw(file, 'SELECT deleted, was FROM changes ORDER BY revision').map((r) => ({ ...r })),
      [
        { deleted: 0, was: null },
        { deleted: 0, was: 'one' },
        { deleted: 1, was: 'two' },
      ],
    );
    assert.equal(await Effect.runPromise(ks.tableRevision('catalogs', '', 'c')), 3, 'a row removed is at the revision that removed it');
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });

  test('REFUSED: a file a newer release wrote is Invalid, and its records and migrations are left as they were', async () => {
    const file = fileOf();
    const scope = Scope.makeUnsafe();
    const ks = await Effect.runPromise(keyspaceIn(file, scope));
    await Effect.runPromise(ks.write('/registry/t/a', create('a')));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    raw(file, `INSERT INTO effect_sql_migrations (migration_id, name) VALUES (${KEYSPACE_SCHEMA + 1}, 'newer')`);
    const rows = raw(file, 'SELECT id, name, value FROM kine ORDER BY id');
    const migrations = raw(file, 'SELECT migration_id, name FROM effect_sql_migrations ORDER BY migration_id');
    const again = Scope.makeUnsafe();
    assert.deepEqual(await answered(keyspaceIn(file, again)), { refused: 'Invalid' });
    await Effect.runPromise(Scope.close(again, Exit.void));
    assert.deepEqual(raw(file, 'SELECT id, name, value FROM kine ORDER BY id'), rows);
    assert.deepEqual(raw(file, 'SELECT migration_id, name FROM effect_sql_migrations ORDER BY migration_id'), migrations);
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

  test('a write publishes its key, a transaction each of its keys, and a body each key it wrote', async () => {
    assert.deepEqual(await published((ks) => ks.write('/registry/runs/a', create('1'))), ['/registry/runs/a']);
    assert.deepEqual(
      await published((ks) =>
        ks.txn([
          ['/registry/runs/a', create('1')],
          ['/registry/cards/b', create('2')],
        ]),
      ),
      ['/registry/runs/a', '/registry/cards/b'],
    );
    assert.deepEqual(
      await published((ks) =>
        ks.within((tx) =>
          Effect.gen(function* () {
            yield* tx.get('/registry/runs/read');
            yield* tx.write('/registry/runs/a', create('1'));
            yield* tx.write('/registry/volumes/f', create('2'));
          }),
        ),
      ),
      ['/registry/runs/a', '/registry/volumes/f'],
    );
  });

  test('a write refused, a transaction rolled back and a body that fails after a write publish nothing', async () => {
    assert.deepEqual(
      await published((ks) =>
        Effect.gen(function* () {
          yield* ks.write('/registry/runs/a', create('1'));
          return yield* ks.write('/registry/runs/a', create('again'));
        }),
      ),
      ['/registry/runs/a'],
      'only the first, which committed',
    );
    assert.deepEqual(
      await published((ks) =>
        ks.txn([
          ['/registry/t/b', create('b')],
          ['/registry/t/b', create('c')],
        ]),
      ),
      [],
    );
    assert.deepEqual(
      await published((ks) =>
        ks.within((tx) =>
          Effect.gen(function* () {
            yield* tx.write('/registry/t/a', create('1'));
            return yield* Effect.fail('the body failed');
          }),
        ),
      ),
      [],
    );
  });

  test('with no hub provided, a write is as it was', async () => {
    const ks = await opened();
    assert.equal((await Effect.runPromise(ks.write('/registry/runs/a', create('1')))).key, '/registry/runs/a');
  });
});

describe('a copy of the file and its rebuilding', () => {
  test('copyTo copies what the keyspace holds, and refuses a file that is there', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    await Effect.runPromise(ks.write('/registry/runs/a', create('1')));
    const copy = path.join(path.dirname(file), 'state.db.copy');
    assert.equal(await Effect.runPromise(ks.copyTo(copy)), true);
    await Effect.runPromise(ks.write('/registry/runs/b', create('2')));
    assert.equal(await Effect.runPromise(ks.copyTo(copy)), false, 'a copy that is there is never written over');
    const held = await Effect.runPromise(keyspaceAt(copy));
    assert.equal((await Effect.runPromise(held.get('/registry/runs/a')))?.value, '1');
    assert.equal(await Effect.runPromise(held.get('/registry/runs/b')), undefined, 'the copy holds the keyspace as it was copied');
  });

  test('compaction empties the text a row kept of the value it replaced, so a record made smaller gives back its first version', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    const first = await Effect.runPromise(ks.write('/registry/runs/a', create('x'.repeat(5000))));
    await Effect.runPromise(ks.write('/registry/runs/a', update('small', first.revision)));
    await Effect.runPromise(ks.compact(0, T0));
    await Effect.runPromise(ks.compact(0, T0 + 1));
    const db = new DatabaseSync(file, { readOnly: true });
    const kept = db.prepare('SELECT SUM(LENGTH(old_value)) AS bytes FROM kine').get();
    db.close();
    assert.equal(kept?.bytes, 0, 'no row keeps the replaced text');
    assert.equal((await Effect.runPromise(ks.get('/registry/runs/a')))?.value, 'small');
  });

  test('shrink rebuilds the file and every record reads as it did', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    await Effect.runPromise(ks.write('/registry/runs/a', create('1')));
    await Effect.runPromise(ks.write('/registry/runs/a', update('2', null)));
    assert.equal(await Effect.runPromise(ks.shrink), true);
    assert.equal((await Effect.runPromise(ks.get('/registry/runs/a')))?.value, '2');
  });

  test('the sweep rebuilds the file once, when the compaction has passed the conversion: the key says shrunk, and a second sweep leaves the file', async () => {
    const file = fileOf();
    const ks = await Effect.runPromise(keyspaceAt(file));
    const big = await Effect.runPromise(ks.write('/registry/runs/a', create('x'.repeat(200_000))));
    await Effect.runPromise(ks.write('/registry/runs/a', update('small', big.revision)));
    const head = await Effect.runPromise(ks.head);
    await Effect.runPromise(ks.docWrite(STEPS_CONVERTED_KEY, create(JSON.stringify({ at: '2026-12-07T00:00:00.000Z', head }))));
    assert.equal(await Effect.runPromise(shrunkOnce(ks)), false, 'before the compaction has passed the conversion, nothing is rebuilt');
    await Effect.runPromise(ks.compact(0, T0));
    await Effect.runPromise(ks.compact(0, T0 + 1));
    const bytes = () => {
      const db = new DatabaseSync(file);
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      db.close();
      return fs.statSync(file).size;
    };
    const before = bytes();
    assert.equal(await Effect.runPromise(shrunkOnce(ks)), true, 'once it has, the file is rebuilt');
    assert.ok(bytes() < before, 'and it is smaller');
    const held = await Effect.runPromise(ks.docGet(STEPS_CONVERTED_KEY));
    assert.equal(JSON.parse(held?.value ?? '{}').shrunk, true);
    assert.equal(await Effect.runPromise(shrunkOnce(ks)), false, 'a second sweep does not rebuild it again');
  });
});

describe('the factories, the frozen store, the conversion marks and the definition index are rows of tables', () => {
  const died = async <A, E>(effect: Effect.Effect<A, E>) => {
    const exit = await Effect.runPromiseExit(effect);
    if (Exit.isSuccess(exit)) return undefined;
    const reason = exit.cause.reasons.find((r) => r._tag === 'Die');
    return reason?._tag === 'Die' ? String(reason.defect instanceof Error ? reason.defect.message : reason.defect) : undefined;
  };
  const FROZEN = '/registry/frozen/abc';

  test('Kine refuses to read or write a key of a moved table, naming the table and how to reach it', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    assert.match((await died(ks.write('/registry/factories/x', create('x')))) ?? '', /factories table.*docWrite/);
    assert.match((await died(ks.get(FROZEN))) ?? '', /frozen table/);
    assert.match((await died(ks.list('/registry/definitions/'))) ?? '', /definitions table/);
    assert.match((await died(ks.keys('/registry/conversions/'))) ?? '', /conversions table/);
  });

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

  test('a record that points to a frozen row needs the row, and the row is kept while a record points to it', async () => {
    const ks = await Effect.runPromise(keyspaceAt(fileOf()));
    assert.deepEqual(await answered(ks.write('/registry/runs/r', pointing('r', [FROZEN]))), { refused: 'dangling', pointer: FROZEN });
    const row = await Effect.runPromise(ks.docWrite(FROZEN, create('f')));
    await Effect.runPromise(ks.write('/registry/runs/r', pointing('r', [FROZEN])));
    assert.deepEqual(await answered(ks.docWrite(FROZEN, { verb: 'delete', expected: row.revision, value: '' })), {
      refused: 'referenced',
      pointer: '/registry/runs/r',
    });
    await Effect.runPromise(ks.write('/registry/runs/r', remove));
    await Effect.runPromise(ks.docWrite(FROZEN, remove));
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

  test('a token is read by its digest, a standing token likewise, a sweep page by task and a subject by its index, none by scan', async () => {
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
