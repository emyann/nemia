/**
 * A store that still holds records as files, as releases before the database kept them, is refused at its first open by a release that
 * imports none (`former-records.store.ts`): `Invalid`, naming each record and the release that imports it, with nothing of the store
 * changed, so the older release opens it again as it was. What no door would have taken is no record and refuses nothing. And it is asked
 * once: a store this release opened is never asked again. Which name is a record is proved (`contracts/former-record.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { CardDoor } from '../cards/cards.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { Invalid } from '../refusal/refusal.ts';
import { RoleDoor } from '../role/role.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { formerRecordsLeft, importedBy, kindsFound } from './former-records.store.ts';
import { keyspaceFile, keyspaceIn, type Keyspace } from './keyspace.store.ts';
import { FILES_IMPORTED } from './schema.store.ts';
import { NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';

const ROOT = scratch('wf-former-records-');

/** A store's folder with the files `files`, by path. */
const storeWith = (files: Readonly<Record<string, string>>) => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  for (const [at, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(home, at)), { recursive: true });
    fs.writeFileSync(path.join(home, at), text);
  }
  return home;
};

/** What `use` answers over the keyspace of the store `home`, opened for it and closed after. */
const opening = <A>(home: string, use: (ks: Keyspace) => Effect.Effect<A, unknown>) => {
  const scope = Scope.makeUnsafe();
  return Effect.runPromiseExit(Effect.flatMap(keyspaceIn(keyspaceFile(home), scope), use)).finally(() =>
    Effect.runPromise(Scope.close(scope, Exit.void)),
  );
};

const opens = (home: string) => opening(home, () => Effect.void);

/** The refusal `exit` ended on. */
const refusalOf = (exit: Exit.Exit<unknown, unknown>) => {
  assert.ok(Exit.isFailure(exit), 'it is refused');
  const failed = exit.cause.reasons.find((reason) => reason._tag === 'Fail');
  assert.ok(failed?._tag === 'Fail');
  const { _tag, details } = failed.error as Invalid;
  return { tag: _tag, causes: details?.causes };
};

/** Every file of the store `home` but its database's, with what it holds and its mode. */
const filesOf = (home: string) =>
  fs
    .readdirSync(home, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.parentPath.endsWith('/db'))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
    .map((at) => [path.relative(home, at), fs.readFileSync(at, 'utf8'), fs.statSync(at).mode]);

/** What the database of the store `home` holds: its schema, and the rows of every table. */
const databaseOf = (home: string) => {
  const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
  try {
    const schema = db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all() as { type: string; name: string }[];
    const tables = schema.filter((one) => one.type === 'table').map((one) => one.name);
    return { schema, rows: tables.map((table) => [table, db.prepare(`SELECT * FROM "${table}"`).all()]) };
  } finally {
    db.close();
  }
};

/** A store an earlier release opened, at the migration `at`, with a factory in its database and the files `files` beside it. */
const openedBefore = async (at: number, files: Readonly<Record<string, string>>) => {
  const home = storeWith({});
  const filed = await opening(home, (ks) =>
    ks.docWrite('/registry/factories/acme', { verb: 'create', expected: null, value: '{"volumes":[]}' }),
  );
  assert.ok(Exit.isSuccess(filed));
  const db = new DatabaseSync(keyspaceFile(home));
  db.exec(`${NO_DAEMON_STATE} DELETE FROM effect_sql_migrations WHERE migration_id > ${at}`);
  db.close();
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(home, name)), { recursive: true });
    fs.writeFileSync(path.join(home, name), text);
  }
  return home;
};

const JOURNAL = { 'engine/tasks/t.jsonl': '{"kind":"filed"}\n' };
const CARD = { 'inbox/idea.md': '---\nworkflow: build\n---\nAn idea.\n' };

describe('a store that still holds a record as a file', () => {
  test('REFUSED: one an earlier release opened names the record and the command, and is left as it was for that release to open', async () => {
    const home = await openedBefore(FILES_IMPORTED - 1, CARD);
    const before = [filesOf(home), databaseOf(home)];
    for (const _ of [1, 2]) {
      const refused = refusalOf(await opens(home));
      assert.equal(refused.tag, 'Invalid');
      assert.deepEqual(refused.causes, [{ reason: 'NotImported', field: 'inbox/idea.md' }]);
      assert.deepEqual([filesOf(home), databaseOf(home)], before, 'nothing of the store changed');
    }
    fs.rmSync(path.join(home, 'inbox/idea.md'));
    assert.ok(Exit.isSuccess(await opens(home)), 'and it opens once the record is gone');
  });

  for (const { name, files, release } of [
    { name: 'a run', files: { 'runs/r-1.json': '{}' }, release: 'v1.72.0' },
    { name: 'a card', files: CARD, release: 'v1.124.0' },
    { name: 'the runtime’s settled marks alone', files: { 'engine/settled.jsonl': '{}\n' }, release: 'v1.124.0' },
  ])
    test(`REFUSED: one with no database that holds ${name} names the release that imports it, and no database is made`, async () => {
      const home = storeWith(files);
      const refused = refusalOf(await opens(home));
      assert.deepEqual(
        refused.causes?.map(({ reason }) => reason),
        ['NotImported'],
      );
      assert.equal(importedBy(formerRecordsLeft(home, 'new'), 0), release);
      assert.deepEqual(fs.readdirSync(home), [(Object.keys(files)[0] ?? '').split('/')[0]]);
      const reads = {
        runs: Effect.flatMap(RunDoor, (door) => door.runs.ids()),
        cards: Effect.flatMap(CardDoor, (door) => door.cards.entries()),
        roles: Effect.flatMap(RoleDoor, (door) => door.roles.every()),
      } satisfies Record<string, Effect.Effect<unknown, unknown>>;
      for (const [door, read] of Object.entries<Effect.Effect<unknown, unknown>>(reads))
        assert.deepEqual(
          refusalOf(await Effect.runPromiseExit(Effect.provideService(read, StoreRoot, home))).causes,
          refused.causes,
          `${door}: a read does not answer it empty`,
        );
    });

  test('REFUSED: one asked before for every record but a journal is refused for a journal, and is left as it was', async () => {
    const home = await openedBefore(FILES_IMPORTED, JOURNAL);
    const before = [filesOf(home), databaseOf(home)];
    for (const _ of [1, 2]) {
      const refused = refusalOf(await opens(home));
      assert.equal(refused.tag, 'Invalid');
      assert.deepEqual(refused.causes, [{ reason: 'NotImported', field: 'engine/tasks/t.jsonl' }]);
      assert.deepEqual([filesOf(home), databaseOf(home)], before, 'nothing of the store changed');
    }
    fs.rmSync(path.join(home, 'engine/tasks/t.jsonl'));
    assert.ok(Exit.isSuccess(await opens(home)), 'and it opens once the journal is gone');
  });

  test('a store asked before for every record but a journal opens with a card dropped in it since', async () => {
    assert.ok(Exit.isSuccess(await opens(await openedBefore(FILES_IMPORTED, CARD))));
  });

  test('a file of another folder of the engine is no journal and refuses nothing', async () => {
    assert.ok(Exit.isSuccess(await opens(await openedBefore(FILES_IMPORTED, { 'engine/runs/x.jsonl': '{}\n' }))));
  });

  test('the refusal names which kinds it found: a feed or the settled marks alone are not said to be journals of tasks', () => {
    const found = (files: Readonly<Record<string, string>>) => kindsFound(formerRecordsLeft(storeWith(files), 'asked'));
    const [feed, marks, tasks] = ["the runtime's feed", "the runtime's settled marks", 'journals of tasks'];
    assert.deepEqual(found({ 'engine/feed.jsonl': '', 'engine/feed.sealed.jsonl': '' }), [feed]);
    assert.deepEqual(found({ 'engine/settled.jsonl': '' }), [marks]);
    assert.deepEqual(found(JOURNAL), [tasks]);
    assert.deepEqual(found({ ...JOURNAL, 'engine/tasks/u.jsonl': '', 'engine/settled.jsonl': '' }), [marks, tasks]);
  });

  test('REFUSED: a record in a factory’s folder that is a link is found, as the import found it', () => {
    const home = storeWith({ 'factories/keep.txt': 'x' });
    const elsewhere = storeWith({ 'servers.json': '{}' });
    fs.symlinkSync(elsewhere, path.join(home, 'factories/acme'));
    fs.symlinkSync(path.join(home, 'gone'), path.join(home, 'factories/lost'));
    assert.deepEqual(formerRecordsLeft(home, 'unasked'), [{ kind: 'factory', at: 'factories/acme/servers.json' }]);
  });

  test('a database v1.124.0 cannot open names no release: only the one that migrated it imports the record', () => {
    const left = formerRecordsLeft(storeWith(CARD), 'unasked');
    assert.deepEqual([importedBy(left, 26), importedBy(left, 27)], ['v1.124.0', null]);
  });

  test('what no door would have taken refuses nothing', async () => {
    const home = await openedBefore(FILES_IMPORTED - 1, {
      'factories/default.json': '{}',
      'inbox/.hidden.md': 'x',
      'inbox/notes.txt': 'x',
      'inbox/dev/build.md': 'x',
      'tokens/readme.json': '{}',
      'runs/r-1.json': '{}',
    });
    assert.ok(Exit.isSuccess(await opens(home)));
  });

  test('a store this release opened is not asked again: a file dropped in it later refuses nothing, and stays', async () => {
    const home = storeWith({});
    assert.ok(Exit.isSuccess(await opens(home)));
    fs.mkdirSync(path.join(home, 'inbox'));
    fs.writeFileSync(path.join(home, 'inbox/idea.md'), 'An idea.\n');
    assert.ok(Exit.isSuccess(await opens(home)));
    assert.equal(fs.readFileSync(path.join(home, 'inbox/idea.md'), 'utf8'), 'An idea.\n');
  });
});
