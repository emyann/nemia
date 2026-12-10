/**
 * The shared table write (`tableWrite`, `tables.store.ts`) through the keyspace's transaction: its revision is the store's one counter
 * beside Kine's, each write leaves a row of the change log, each refusal leaves nothing, a row that names a File names one that is there,
 * a File a row names is kept, and the SQL foreign keys stand behind both.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { Effect, Exit, PubSub, Scope } from 'effect';
import { StoreWrites, storeWritesLayer } from '../pace/pace.store.ts';
import { scratch } from 'test-kit/scratch';
import { keyspaceIn, type Keyspace } from './keyspace.store.ts';
import { tableKeyOf } from './keyspace.ts';
import type { TableWriteOf } from './tables.store.ts';

/** A fresh keyspace file of its own, opened. */
async function opened() {
  const file = path.join(scratch('wf-tables-'), 'db', 'state.db');
  const scope = Scope.makeUnsafe();
  const keyspace = await Effect.runPromise(keyspaceIn(file, scope));
  return { file, keyspace, close: () => Effect.runPromise(Scope.close(scope, Exit.void)) };
}

/** A write of the File `name` of `acme`. */
const aFile = (name: string, verb: TableWriteOf['verb'] = 'create', expected: number | null = null) =>
  ({
    verb,
    namespace: 'acme',
    name,
    expected,
    columns: { digest: 'sha256:00', size: 1, created_at: '2026-11-01T00:00:00.000Z', doc: '{}' },
    files: [],
  }) satisfies TableWriteOf;

/** A write of the proposal `name` of `acme` that names the Files `files`. */
const aProposal = (name: string, files: readonly string[], verb: TableWriteOf['verb'] = 'create', expected: number | null = null) =>
  ({
    verb,
    namespace: 'acme',
    name,
    expected,
    columns: {
      phase: 'waiting',
      title: 't',
      proposed_by: 'a',
      created_at: '2026-11-01T00:00:00.000Z',
      objects_file: files[0] ?? null,
      result_file: files[1] ?? null,
      doc: '{}',
    },
    files,
  }) satisfies TableWriteOf;

/** What a keyspace answered or the refusal it failed with. */
async function answered<A>(effect: Effect.Effect<A, { readonly refusal: string; readonly pointer: string | null }>) {
  const exit = await Effect.runPromiseExit(effect);
  if (Exit.isSuccess(exit)) return exit.value;
  const failed = exit.cause.reasons.find((r) => r._tag === 'Fail');
  if (failed?._tag === 'Fail') return { refused: failed.error.refusal, pointer: failed.error.pointer };
  throw exit.cause;
}

/** The raw rows `sql` selects from `file`. */
function raw(file: string, sql: string) {
  const db = new DatabaseSync(file);
  try {
    return db
      .prepare(sql)
      .all()
      .map((row) => ({ ...row }));
  } finally {
    db.close();
  }
}

/** The head `keyspace` stands at. */
const headOf = (keyspace: Keyspace) => Effect.runPromise(keyspace.head);

test('a Kine write, a table write and a Kine write take three consecutive revisions, and the head reads the last', async () => {
  const { keyspace, close } = await opened();
  const first = await Effect.runPromise(keyspace.write('/registry/t/a', { verb: 'create', expected: null, value: 'a' }));
  const row = await Effect.runPromise(keyspace.within((tx) => tx.put('files', aFile('file_a'))));
  const last = await Effect.runPromise(keyspace.write('/registry/t/b', { verb: 'create', expected: null, value: 'b' }));
  assert.deepEqual([first.revision, row.revision, last.revision], [1, 2, 3]);
  assert.equal(await headOf(keyspace), 3);
  await close();
});

test('each table write leaves a row of the change log in its own transaction, and a refused one leaves none', async () => {
  const { file, keyspace, close } = await opened();
  const made = await Effect.runPromise(keyspace.within((tx) => tx.put('files', aFile('file_a'))));
  await Effect.runPromise(keyspace.within((tx) => tx.put('files', aFile('file_a', 'update', made.revision))));
  assert.deepEqual(await answered(keyspace.within((tx) => tx.put('files', aFile('file_a')))), { refused: 'exists', pointer: null });
  assert.deepEqual(await answered(keyspace.within((tx) => tx.put('files', aFile('file_b', 'update')))), {
    refused: 'missing',
    pointer: null,
  });
  assert.deepEqual(await answered(keyspace.within((tx) => tx.put('files', aFile('file_a', 'update', made.revision)))), {
    refused: 'stale',
    pointer: null,
  });
  assert.deepEqual(raw(file, 'SELECT revision, kind, name, created_revision, deleted FROM changes ORDER BY revision'), [
    { revision: 1, kind: 'files', name: 'file_a', created_revision: 1, deleted: 0 },
    { revision: 2, kind: 'files', name: 'file_a', created_revision: 1, deleted: 0 },
  ]);
  assert.equal(await headOf(keyspace), 2);
  await close();
});

test('REFUSED dangling: a proposal that names a File the store does not hold is written nowhere, naming the File', async () => {
  const { file, keyspace, close } = await opened();
  assert.deepEqual(await answered(keyspace.within((tx) => tx.put('proposals', aProposal('p-aaaaa', ['file_x'])))), {
    refused: 'dangling',
    pointer: '/registry/files/acme/file_x',
  });
  assert.deepEqual(raw(file, 'SELECT name FROM proposals'), []);
  assert.deepEqual(raw(file, 'SELECT revision FROM changes'), []);
  assert.equal(await headOf(keyspace), 0);
  await close();
});

test("REFUSED referenced: the delete of a File a proposal names, and of one a card's `card_files` row names", async () => {
  const { keyspace, close } = await opened();
  await Effect.runPromise(keyspace.within((tx) => tx.put('files', aFile('file_a'))));
  await Effect.runPromise(keyspace.within((tx) => tx.put('files', aFile('file_b'))));
  await Effect.runPromise(keyspace.within((tx) => tx.put('proposals', aProposal('p-aaaaa', ['file_a']))));
  await Effect.runPromise(
    keyspace.within((tx) =>
      Effect.gen(function* () {
        yield* tx.put('cards', {
          verb: 'create',
          namespace: '',
          name: 'c',
          expected: null,
          columns: { filed_at: '', doc: '{}' },
          files: [],
        });
        yield* tx.rows.run("INSERT INTO card_files (card_namespace, card, namespace, file) VALUES ('', 'c', 'acme', 'file_b')");
      }),
    ),
  );
  const del = (name: string) => keyspace.within((tx) => tx.put('files', aFile(name, 'delete')));
  assert.deepEqual(await answered(del('file_a')), { refused: 'referenced', pointer: '/registry/proposals/acme/p-aaaaa' });
  assert.deepEqual(await answered(del('file_b')), { refused: 'referenced', pointer: '/registry/cards/c' });
  await Effect.runPromise(keyspace.within((tx) => tx.put('proposals', aProposal('p-aaaaa', [], 'delete'))));
  await Effect.runPromise(del('file_a'));
  await Effect.runPromise(
    keyspace.within((tx) => tx.put('cards', { verb: 'delete', namespace: '', name: 'c', expected: null, columns: {}, files: [] })),
  );
  await Effect.runPromise(del('file_b'));
  assert.deepEqual(
    await Effect.runPromise(keyspace.rows.all('SELECT card FROM card_files', [])),
    [],
    'a card removed takes its rows with it',
  );
  await close();
});

test('a raw insert of a proposal that names no File fails on the foreign key', async () => {
  const { keyspace, close } = await opened();
  const insert = keyspace.within((tx) =>
    tx.rows.run(
      "INSERT INTO proposals (namespace, name, revision, created_revision, phase, title, proposed_by, created_at, objects_file, result_file, doc) VALUES ('acme', 'p', 1, 1, 'waiting', 't', 'a', '', 'file_x', NULL, '{}')",
    ),
  );
  const exit = await Effect.runPromiseExit(insert);
  assert.equal(Exit.isFailure(exit), true);
  await close();
});

test('a watch of a kind from before its move is gone, from the move on it replays the change log, and a compaction deletes the log', async () => {
  const { file, keyspace, close } = await opened();
  await Effect.runPromise(keyspace.write('/registry/t/a', { verb: 'create', expected: null, value: 'a' }));
  const start = (from: number, compacted: number, movedAt: number, head: number) =>
    movedAt > from ? ({ refused: 'gone' } as const) : ({ replayAfter: from, compacted, head } as const);
  raw(file, "UPDATE kind_moves SET revision = 1 WHERE kind = 'files'");
  assert.deepEqual(await Effect.runPromise(keyspace.sinceKind(0, { prefixes: [], tables: ['files'] }, start)), { refused: 'gone' });
  const made = await Effect.runPromise(keyspace.within((tx) => tx.put('files', aFile('file_a'))));
  const since = await Effect.runPromise(keyspace.sinceKind(1, { prefixes: ['/registry/t/'], tables: ['files'] }, start));
  assert.deepEqual(since, {
    changes: [],
    tableChanges: [
      {
        table: 'files',
        namespace: 'acme',
        name: 'file_a',
        revision: made.revision,
        createRevision: made.revision,
        deleted: false,
        was: null,
      },
    ],
    head: 2,
  });
  await Effect.runPromise(keyspace.compact(0, 10));
  await Effect.runPromise(keyspace.compact(0, 11));
  assert.deepEqual(raw(file, 'SELECT revision FROM changes'), []);
  assert.deepEqual(raw(file, 'SELECT compacted FROM store_revision'), [{ compacted: 2 }]);
  await close();
});

test("a column named by revisionColumns holds the write's own revision after a create and after an update, and the others hold what was given", async () => {
  const { file, keyspace, close } = await opened();
  const moved = (verb: TableWriteOf['verb'], expected: number | null) => ({
    ...aFile('file_a', verb, expected),
    revisionColumns: ['size'],
  });
  const made = await Effect.runPromise(keyspace.within((tx) => tx.put('files', moved('create', null))));
  assert.deepEqual(raw(file, "SELECT revision, size, digest FROM files WHERE name = 'file_a'"), [
    { revision: made.revision, size: made.revision, digest: 'sha256:00' },
  ]);
  await Effect.runPromise(keyspace.write('/registry/t/a', { verb: 'create', expected: null, value: 'a' }));
  const updated = await Effect.runPromise(keyspace.within((tx) => tx.put('files', moved('update', made.revision))));
  assert.ok(updated.revision > made.revision);
  assert.deepEqual(raw(file, "SELECT revision, size FROM files WHERE name = 'file_a'"), [
    { revision: updated.revision, size: updated.revision },
  ]);
  await close();
});

test("a table write announces its row's key, and the key `published' names instead where it has one, and not the row's", async () => {
  const announced = (write: TableWriteOf) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const hub = yield* StoreWrites;
          assert.ok(hub, 'a hub is provided');
          const sub = yield* PubSub.subscribe(hub);
          const { keyspace, close } = yield* Effect.promise(() => opened());
          yield* keyspace.within((tx) => tx.put('files', write));
          yield* Effect.promise(close);
          return yield* PubSub.takeBetween(sub, 0, 100);
        }).pipe(Effect.provide(storeWritesLayer())),
      ),
    );
  assert.deepEqual(await announced(aFile('file_a')), [tableKeyOf('files', 'acme', 'file_a')]);
  assert.deepEqual(await announced({ ...aFile('file_a'), published: '/registry/runstatus/a' }), ['/registry/runstatus/a']);
});
