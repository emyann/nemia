/**
 * `labelsWhere` renders a label selector to SQL over the `labels` table: on the same maps it keeps exactly the rows `selectsLabels` keeps,
 * for each operator, for an AND of clauses, an OR of selectors, and for no selector at all.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { parseSelectors, selectsLabels } from '../watch/selector.ts';
import { labelsWhere } from './labels.store.ts';

/** The labels each fixture row carries: one with none, one that lacks a key the selectors name, and some that hold it. */
const ROWS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  bare: {},
  acme: { factory: 'acme' },
  acmeTeam: { factory: 'acme', team: 'core' },
  harbour: { factory: 'harbour', team: 'edge' },
  teamOnly: { team: 'core' },
  other: { factory: 'quay', team: 'ops', tier: 'gold' },
};

/** The fixture rows in a table of their own beside the `labels` table, as the keyspace's tables hold them. */
function seeded() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE things (namespace TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (namespace, name))');
  db.exec(
    'CREATE TABLE labels (kind TEXT NOT NULL, namespace TEXT NOT NULL, name TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, namespace, name, key))',
  );
  for (const [name, labels] of Object.entries(ROWS)) {
    db.prepare('INSERT INTO things (namespace, name) VALUES (?, ?)').run('', name);
    for (const [key, value] of Object.entries(labels))
      db.prepare("INSERT INTO labels (kind, namespace, name, key, value) VALUES ('things', ?, ?, ?, ?)").run('', name, key, value);
  }
  return db;
}

/** The names the SQL condition for `selectors` keeps, and the names `selectsLabels` keeps of the same maps. */
function kept(selectors: readonly string[]) {
  const db = seeded();
  try {
    const parsed = parseSelectors(selectors);
    const where = labelsWhere('things', 't', parsed);
    const sql = db
      .prepare(`SELECT t.name AS name FROM things AS t WHERE ${where.text} ORDER BY t.name`)
      .all(...where.params)
      .map((row) => String(row.name));
    const pure = Object.entries(ROWS)
      .filter(([, labels]) => selectsLabels(parsed, labels))
      .map(([name]) => name)
      .sort();
    return { sql, pure };
  } finally {
    db.close();
  }
}

const SELECTORS = [
  [],
  ['factory=acme'],
  ['factory!=acme'],
  ['factory in (acme,harbour)'],
  ['factory notin (acme,harbour)'],
  ['team'],
  ['factory=acme,team=core'],
  ['factory=acme,team!=core'],
  ['factory=acme', 'team=edge'],
  ['factory in (acme,quay),team notin (core)', 'tier'],
] as const;

for (const selectors of SELECTORS)
  test(`labelsWhere keeps what selectsLabels keeps for ${selectors.length === 0 ? 'no selector' : selectors.join(' | ')}`, () => {
    const { sql, pure } = kept(selectors);
    assert.deepEqual(sql, pure);
  });

test('a negated clause keeps the rows that lack its key, and an equality keeps none of them', () => {
  assert.deepEqual(kept(['factory!=acme']).sql, ['bare', 'harbour', 'other', 'teamOnly']);
  assert.deepEqual(kept(['factory=acme']).sql, ['acme', 'acmeTeam']);
});

test('the empty condition is true of every row', () => {
  assert.deepEqual(kept([]).sql, Object.keys(ROWS).sort());
});
