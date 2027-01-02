/**
 * A store that still holds a run as a release before the frozen store wrote it is refused at its first open by a release that converts
 * none (`unconverted-runs.store.ts`): `Invalid`, naming each run, with nothing of the store changed, so the release that converts opens it
 * again as it was. It is asked once, and the migration that says so drops the marks of the conversions. Which run is one is proved
 * (`contracts/unconverted-run.contract.ts`): here each fact it is judged by is read off a real store.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceFile, keyspaceIn } from './keyspace.store.ts';
import { RUNS_CONVERTED } from './schema.store.ts';
import { convertedBy } from './unconverted-runs.store.ts';
import { NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';

const ROOT = scratch('wf-unconverted-runs-');

/** The store `home` opened and closed: how it ended. */
const opens = (home: string) => {
  const scope = Scope.makeUnsafe();
  return Effect.runPromiseExit(keyspaceIn(keyspaceFile(home), scope)).finally(() => Effect.runPromise(Scope.close(scope, Exit.void)));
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

/** A run planted in a store: the text of its record, and the files under its own folder, by path. */
type Planted = { readonly doc: string; readonly files?: readonly string[] };

const CONVERTED = JSON.stringify({ agentFiles: {} });

/** The record of the run `id` of the store `home` rewritten. */
const recorded = (home: string, id: string, doc: string) =>
  over(home, (db) => db.prepare('UPDATE runs SET doc = ? WHERE name = ?').run(doc, id));

/** A store the release before left, with the runs `runs` by id and the conversions' marks `marks`. */
const left = async (runs: Readonly<Record<string, Planted>>, marks: readonly string[] = []) => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  assert.ok(Exit.isSuccess(await opens(home)));
  over(home, (db) => {
    db.exec(`${NO_DAEMON_STATE} DELETE FROM effect_sql_migrations WHERE migration_id >= ${RUNS_CONVERTED}`);
    const run = db.prepare(
      "INSERT INTO runs (namespace, name, revision, created_revision, doc, run_namespace, stamp_revision, open) VALUES ('', ?, 1, 1, ?, 'default', 1, 0)",
    );
    for (const [id, { doc }] of Object.entries(runs)) run.run(id, doc);
    const mark = db.prepare("INSERT INTO conversions (namespace, name, revision, created_revision, doc) VALUES ('', ?, 1, 1, '{}')");
    for (const name of marks) mark.run(name);
  });
  for (const [id, { files = [] }] of Object.entries(runs))
    for (const file of files) {
      const to = path.join(home, 'runs', id, file);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, file, { mode: 0o444 });
    }
  return home;
};

/** The causes the open of the store `home` is refused with. */
const refusedOf = async (home: string) => {
  const exit = await opens(home);
  assert.ok(Exit.isFailure(exit), 'it is refused');
  const failed = exit.cause.reasons.find((reason) => reason._tag === 'Fail');
  assert.ok(failed?._tag === 'Fail');
  const { _tag, details } = failed.error;
  assert.equal(_tag, 'Invalid');
  return details?.causes;
};

const named = (...ids: readonly string[]) => ids.map((id) => ({ reason: 'NotImported', field: `runs/${id}` }));

/** Every file of the store `home` but its database's, with what it holds and its mode, and every row of its database. */
const all = (home: string) => {
  const files = fs
    .readdirSync(home, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.parentPath.endsWith('/db'))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
    .map((file) => [path.relative(home, file), fs.readFileSync(file, 'utf8'), fs.statSync(file).mode]);
  return over(home, (db) => {
    const schema = db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all() as { type: string; name: string }[];
    const tables = schema.filter((one) => one.type === 'table').map((one) => one.name);
    return { files, schema, rows: tables.map((table) => [table, db.prepare(`SELECT * FROM "${table}"`).all()]) };
  });
};

const marksOf = (home: string) =>
  over(home, (db) =>
    db
      .prepare('SELECT name FROM conversions ORDER BY name')
      .all()
      .map(({ name }) => name),
  );

describe('a store that still holds a run as an earlier release wrote it', () => {
  test('REFUSED: the runs that hold an old copy, name their own home or lack their agents are named, and the store is left as it was', async () => {
    const home = await left({
      'r-copy': { doc: CONVERTED, files: ['workflow/ab/step.md'] },
      'r-home': { doc: JSON.stringify({ agentFiles: {}, homeFiles: 'ab' }) },
      'r-none': { doc: JSON.stringify({ workflowFiles: 'ab' }) },
      'r-over': { doc: CONVERTED, files: ['artifacts/build/note.md'] },
    });
    const before = all(home);
    for (const _ of [1, 2]) {
      assert.deepEqual(await refusedOf(home), named('r-copy', 'r-home', 'r-none'));
      assert.deepEqual(all(home), before, 'nothing of the store changed');
    }
    fs.rmSync(path.join(home, 'runs/r-copy/workflow'), { recursive: true });
    recorded(home, 'r-home', CONVERTED);
    recorded(home, 'r-none', CONVERTED);
    assert.ok(Exit.isSuccess(await opens(home)), 'and it opens once they are converted');
  });

  test('REFUSED: a store marked converted that holds a run without its agents', async () => {
    assert.deepEqual(await refusedOf(await left({ 'r-none': { doc: '{}' } }, ['frozen', 'home'])), named('r-none'));
  });

  for (const mark of ['frozen', 'home'])
    test(`REFUSED: the mark ${mark} alone does not say the store is converted`, async () => {
      const home = await left({ 'r-home': { doc: JSON.stringify({ agentFiles: {}, homeFiles: 'ab' }) } }, [mark]);
      assert.deepEqual(await refusedOf(home), named('r-home'));
    });

  test('a store marked converted opens, whatever a converted run’s folder holds, and its marks go', async () => {
    const home = await left({ 'r-over': { doc: CONVERTED, files: ['workflow/ab/step.md'] } }, ['frozen', 'home', 'imported']);
    assert.ok(Exit.isSuccess(await opens(home)));
    assert.deepEqual(marksOf(home), ['imported']);
  });

  test('a store no daemon ever ticked opens with a run as a start writes it', async () => {
    const home = await left({ 'r-new': { doc: CONVERTED, files: ['artifacts/build/note.md', 'inputs/brief.md', 'work/build/a.md'] } });
    assert.ok(Exit.isSuccess(await opens(home)));
  });

  test('a folder of no run, and a record that is no JSON, refuse nothing', async () => {
    const home = await left({ 'r-torn': { doc: '{"agentFiles":' } });
    fs.mkdirSync(path.join(home, 'runs/r-gone/workflow'), { recursive: true });
    assert.ok(Exit.isSuccess(await opens(home)));
  });

  test('a store this release opened is not asked again', async () => {
    const home = await left({ 'r-over': { doc: CONVERTED } });
    assert.ok(Exit.isSuccess(await opens(home)));
    fs.mkdirSync(path.join(home, 'runs/r-over/workflow'), { recursive: true });
    assert.ok(Exit.isSuccess(await opens(home)));
  });

  test('a run’s folders of the kind that is gone lose their rows, and no other does', async () => {
    const home = await left({});
    over(home, (db) => {
      const row = db.prepare(
        "INSERT INTO run_folders (run, run_created, factory, kind, name, state) VALUES ('r-over', 1, 'default', ?, '', 'there')",
      );
      for (const kind of ['home', 'cache']) row.run(kind);
    });
    assert.ok(Exit.isSuccess(await opens(home)));
    assert.deepEqual(
      over(home, (db) =>
        db
          .prepare('SELECT kind FROM run_folders')
          .all()
          .map(({ kind }) => kind),
      ),
      ['cache'],
    );
  });

  test('a database v1.125.0 cannot open names no release', () => {
    assert.deepEqual([convertedBy(36), convertedBy(37)], ['v1.125.0', null]);
  });
});
