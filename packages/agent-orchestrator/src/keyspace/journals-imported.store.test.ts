/**
 * The migration that ends the import of the runtime's journals (`journals-imported.store.ts`), over a store the release before left at
 * migration 35: the copy the import kept is under `imported/`, whose notice starts again with it, also where an open was cut after the
 * move; and a copy that could not be moved is left whole, the store opened all the same, and said by `nemia doctor`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Logger, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { importedJournalsSaid } from '../store-files/imported-folder.store.ts';
import { keyspaceFile, keyspaceIn } from './keyspace.store.ts';
import { JOURNALS_IMPORTED, KEYSPACE_SCHEMA } from './schema.store.ts';
import { NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';

const ROOT = scratch('wf-journals-imported-');

/** Opens the store `home` and closes it: how it ended, and what was logged. */
const opens = async (home: string) => {
  const logged: string[] = [];
  const keeper = Logger.make(({ message }) => void logged.push((Array.isArray(message) ? message : [message]).join(' ')));
  const scope = Scope.makeUnsafe();
  const exit = await Effect.runPromiseExit(keyspaceIn(keyspaceFile(home), scope).pipe(Effect.provide(Logger.layer([keeper]))));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  return { opened: Exit.isSuccess(exit), logged };
};

/** What `use` answers over the database of the store `home`. */
const over = <A>(home: string, use: (db: DatabaseSync) => A) => {
  const db = new DatabaseSync(keyspaceFile(home));
  try {
    return use(db);
  } finally {
    db.close();
  }
};

/** What the database says: its last migration, whether it has the imports' table, and how many notices of `imported/` run. */
const said = (home: string) =>
  over(home, (db) => ({
    at: db.prepare('SELECT MAX(migration_id) AS at FROM effect_sql_migrations').get()?.at,
    table: db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'task_imports'").get()?.n,
    notices: db.prepare("SELECT COUNT(*) AS n FROM conversions WHERE name = 'imported'").get()?.n,
  }));

const BEFORE = { at: JOURNALS_IMPORTED - 1, table: 1, notices: 1 };
const AFTER = { at: KEYSPACE_SCHEMA, table: 0, notices: 0 };

/** A store the release before left, with a running notice of `imported/` and a journal at each of `files`. */
const left = async (files: readonly string[]) => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  assert.ok((await opens(home)).opened);
  over(home, (db) => {
    db.exec(`${NO_DAEMON_STATE} DELETE FROM effect_sql_migrations WHERE migration_id >= ${JOURNALS_IMPORTED}`);
    db.exec('CREATE TABLE task_imports (at TEXT NOT NULL)');
    db.exec("INSERT INTO conversions (namespace, name, revision, created_revision, doc) VALUES ('', 'imported', 1, 1, '{}')");
  });
  for (const at of files) {
    fs.mkdirSync(path.dirname(path.join(home, at)), { recursive: true });
    fs.writeFileSync(path.join(home, at), at);
  }
  return home;
};

const COPY = 'engine/imported/tasks/t.jsonl';
const MOVED = 'imported/engine/tasks/t.jsonl';
const there = (home: string, at: string) => fs.existsSync(path.join(home, at));

test('the copy the import kept is moved under imported/, whose notice starts again, and the table of imports goes', async () => {
  const home = await left([COPY, 'imported/inbox/old.md']);
  assert.ok((await opens(home)).opened);
  assert.deepEqual([there(home, MOVED), there(home, 'engine/imported'), there(home, 'imported/inbox/old.md')], [true, false, true]);
  assert.deepEqual(said(home), AFTER);
  assert.equal(importedJournalsSaid(home), undefined);
});

test('a store with no copy keeps the notice that runs, and no folder is made', async () => {
  const home = await left([]);
  assert.ok((await opens(home)).opened);
  assert.deepEqual(said(home), { ...AFTER, notices: 1 });
  assert.equal(there(home, 'imported'), false);
});

test('an open cut between the move and its commit leaves one copy, whole, and the next open starts the notice again', async () => {
  const home = await left([COPY, 'engine/imported/feed.jsonl']);
  over(home, (db) => db.exec("CREATE TRIGGER cut BEFORE DELETE ON conversions BEGIN SELECT RAISE(ABORT, 'cut'); END"));
  assert.equal((await opens(home)).opened, false);
  assert.deepEqual([there(home, MOVED), there(home, 'imported/engine/feed.jsonl'), there(home, 'engine/imported')], [true, true, false]);
  assert.deepEqual(said(home), BEFORE);
  over(home, (db) => db.exec('DROP TRIGGER cut'));
  assert.ok((await opens(home)).opened);
  assert.deepEqual([there(home, MOVED), said(home)], [true, AFTER]);
});

for (const { name, stage } of [
  { name: 'its name is taken', stage: (home: string) => fs.mkdirSync(path.join(home, 'imported/engine/taken'), { recursive: true }) },
  {
    name: 'imported/ is a link out of the store',
    stage: (home: string) => fs.symlinkSync(fs.mkdtempSync(path.join(ROOT, 'elsewhere-')), path.join(home, 'imported')),
  },
  {
    name: 'engine/imported is a link out of the store',
    stage: (home: string) => {
      const elsewhere = path.join(fs.mkdtempSync(path.join(ROOT, 'elsewhere-')), 'copy');
      fs.renameSync(path.join(home, 'engine/imported'), elsewhere);
      fs.symlinkSync(elsewhere, path.join(home, 'engine/imported'));
    },
  },
])
  test(`where the copy cannot be moved since ${name}, the store opens, the copy stays whole, and the log and nemia doctor name it`, async () => {
    const home = await left([COPY]);
    stage(home);
    const { opened, logged } = await opens(home);
    assert.ok(opened, 'the migration commits');
    assert.deepEqual([said(home).at, said(home).table], [AFTER.at, AFTER.table]);
    assert.deepEqual([there(home, COPY), there(home, MOVED)], [true, false]);
    const at = path.join(home, 'engine/imported');
    assert.ok(logged.some((line) => line.includes(at)));
    assert.ok(importedJournalsSaid(home)?.includes(at));
  });
