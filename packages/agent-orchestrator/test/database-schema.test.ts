/**
 * The database document is what the migrations give: a migration added, a column changed by hand, a table with no sentence and a sentence
 * for a table that is gone are each refused, naming the command or the constant to edit.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import { KEYSPACE_MIGRATIONS } from '../src/keyspace/schema.store.ts';
import { FILE_CLASSES } from '../src/store-files/index.ts';
import {
  databaseSchema,
  filesUnsaid,
  KEPT_FOLDERS,
  SCHEMA_COMMAND,
  SCHEMA_DOC,
  schemaDocument,
  staleness,
  unsaid,
} from './database-schema.ts';

/** A migration that runs `statement`. */
const running = (statement: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql.unsafe(statement);
  });

test('the committed document is what the migrations give', async () => {
  const generated = schemaDocument(await Effect.runPromise(databaseSchema()));
  assert.deepEqual(staleness(fs.readFileSync(SCHEMA_DOC, 'utf8'), generated), []);
  for (const key of Object.keys(KEYSPACE_MIGRATIONS))
    assert.ok(generated.includes(`| ${Number.parseInt(key, 10)} | \`${key.slice(key.indexOf('_') + 1)}\` |`), key);
  assert.ok(generated.includes('## effect_sql_migrations'));
});

test('each table the rule of the layout names is one the migrations leave', async () => {
  const tables = (await Effect.runPromise(databaseSchema())).tables.map((t) => t.name);
  for (const [name, { tables: named }] of Object.entries(FILE_CLASSES))
    assert.deepEqual(
      named.filter((table) => !tables.includes(table)),
      [],
      name,
    );
});

test('each folder the store keeps is said among what stays in files; REFUSED: one that is not', () => {
  assert.deepEqual(filesUnsaid(KEPT_FOLDERS), []);
  assert.deepEqual(filesUnsaid([...KEPT_FOLDERS, 'parcels']), ['parcels']);
});

test('REFUSED: a migration appended without the document written again', async () => {
  const committed = fs.readFileSync(SCHEMA_DOC, 'utf8');
  const more = { ...KEYSPACE_MIGRATIONS, '0099_extra': running('ALTER TABLE files ADD COLUMN extra TEXT') };
  const generated = schemaDocument(await Effect.runPromise(databaseSchema(more)));
  const faults = staleness(committed, generated);
  assert.equal(faults.length, 1);
  assert.ok(faults[0].includes(SCHEMA_COMMAND));
});

test('REFUSED: a hand edit of the document', () => {
  const committed = fs.readFileSync(SCHEMA_DOC, 'utf8');
  const edited = committed.replace('| `revision` | INTEGER |', '| `revision` | TEXT |');
  assert.notEqual(edited, committed);
  const faults = staleness(edited, committed);
  assert.equal(faults.length, 1);
  assert.ok(faults[0].includes(SCHEMA_COMMAND));
});

test('REFUSED: a new table with no sentence', async () => {
  const more = { ...KEYSPACE_MIGRATIONS, '0099_extra': running('CREATE TABLE extra (id INTEGER PRIMARY KEY)') };
  const schema = await Effect.runPromise(databaseSchema(more));
  assert.deepEqual(unsaid(schema), { missing: ['extra'], gone: [] });
  assert.throws(() => schemaDocument(schema));
});

test('REFUSED: a sentence for a table that is gone', async () => {
  const schema = await Effect.runPromise(databaseSchema());
  const without = { ...schema, tables: schema.tables.filter((t) => t.name !== 'files') };
  assert.deepEqual(unsaid(without), { missing: [], gone: ['files'] });
  assert.throws(() => schemaDocument(without));
});

test('an integer primary key is not null, and an autoincrement one says so', async () => {
  const more = {
    ...KEYSPACE_MIGRATIONS,
    '0099_extra': running('CREATE TABLE extra (id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT)'),
    '0098_plain': running('CREATE TABLE plain (name TEXT PRIMARY KEY, n INTEGER)'),
  };
  const schema = await Effect.runPromise(databaseSchema(more));
  const id = schema.tables.find((t) => t.name === 'extra')?.columns.find((c) => c.name === 'id');
  assert.ok(id?.notNull && id.autoincrement);
  const name = schema.tables.find((t) => t.name === 'plain')?.columns.find((c) => c.name === 'name');
  assert.ok(name && !name.notNull && !name.autoincrement);
});
