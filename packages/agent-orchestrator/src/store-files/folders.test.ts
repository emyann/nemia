/**
 * The rows of the folders a run leaves, on a real folder: the Run door over a keyspace in memory, or over a file where the store is one of
 * before. Which folder has a row, what a look writes of it and which file is left behind are proved (`contracts/run-folder.contract.ts`,
 * `contracts/work-left.contract.ts`); here is what the proofs do not reach: that the store asks them of what is on the disk, when a run is
 * looked at, and what a reader is told. What a kill leaves is `test/products-kills.test.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { aStore, ID, keyspaceFile, openedAt, runOf, stepAt, type Store } from '../../test/products-stage.ts';
import type { Measured } from './folders.store.ts';
import { NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';

const run = Effect.runPromise;

/** A file under the store's folder. */
const put = (s: Store, at: string, text = 'x') => {
  fs.mkdirSync(path.dirname(path.join(s.home, at)), { recursive: true });
  fs.writeFileSync(path.join(s.home, at), text);
};

/** The rows of the run's folders: each by its kind and name, and its size, `-` where it has none, said gone where it is. */
const foldersOf = async (s: Store) => {
  const rows = await run(
    s.ks.rows.all<{ kind: string; name: string; state: string; size: number | null }>(
      `SELECT d.kind, d.name, d.state, d.size FROM run_folders AS d JOIN runs AS r ON r.name = d.run AND r.created_revision = d.run_created
       WHERE d.run = ? ORDER BY d.kind, d.name`,
      [ID],
    ),
  );
  return Object.fromEntries(rows.map(({ kind, name, state, size }) => [`${kind}/${name}`, `${state} ${size ?? '-'}`]));
};

const stampOf = async (s: Store) => (await run(s.door.products.holders())).runs.get(ID)?.stamp ?? '';

/** What a sweep read of the run at the stamp it has now. */
const swept = async (s: Store, sizes: Readonly<Record<string, number>>, transcripts: Measured['transcripts'] = null) =>
  ({
    stamp: await stampOf(s),
    sizes: new Map(Object.entries(sizes).map(([key, size]) => [key, { size, files: 1 }])),
    transcripts,
  }) satisfies Measured;

const measured = (s: Store, read: Measured) => run(s.door.products.measured(ID, read));

/** `step` signed off in the folder `runs/<id>/work/<folder>`, filed `minute` minutes past ten. */
const inFolder = (s: Store, step: string, { signed = true, n = 1, folder = step, minute = 0 } = {}) => ({
  ...stepAt(step, signed, { n }),
  workspace: path.join(s.home, 'runs', ID, 'work', folder),
  filedAt: `2026-12-30T10:${String(minute).padStart(2, '0')}:00.000Z`,
});

/** What the run's steps left behind, by the task that signed off last. */
const leftOf = async (s: Store) => Object.fromEntries(await run(s.door.products.workLeft(ID)));

describe('which folders of a run have a row', () => {
  test("each folder of a run on a repository has one, its checks' logs and closeouts one each, a row that names no task among them, and no file has any", async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    for (const at of ['src/a.ts', 'node_modules/x/index.js', 'src/node_modules/y/index.js']) put(s, `worktrees/${ID}/make/${at}`);
    put(s, `worktrees/${ID}/review/a.ts`);
    put(s, `worktrees/${ID}/.clearing/old/a.ts`);
    for (const at of ['cache/npm/a', 'inputs/card.md', 'log.txt']) put(s, `runs/${ID}/${at}`);
    put(s, `runs/${ID}/artifacts/make/checks/unit/check.log`);
    await run(
      s.ks.within((tx) =>
        tx.rows.run("INSERT INTO checks (run, step, try, name, verdict, task) VALUES (?, 'make', 1, 'unit', 'passed', NULL)", [ID]),
      ),
    );
    put(s, 'checks/r-1-make-check-unit.closeout.json', '{}');
    await s.pass();
    assert.deepEqual(await foldersOf(s), {
      'cache/': 'there -',
      'check-closeouts/': 'there -',
      'check-logs/': 'there -',
      'dependencies/make': 'there -',
      'inputs/': 'there -',
      'worktree/make': 'there -',
      'worktree/review': 'there -',
    });
    const head = await run(s.ks.head);
    await run(s.door.products.list(ID, () => Effect.succeed([])));
    assert.equal(await run(s.ks.head), head, 'a second look writes nothing');
  });

  test("REFUSED: a factory's volume, linked where a work folder or a worktree would be, has no row", async () => {
    const s = await aStore();
    const volume = scratch('wf-volume-');
    fs.writeFileSync(path.join(volume, 'kept.md'), 'kept');
    await run(s.door.runs.create(runOf({ make: inFolder(s, 'make') })));
    put(s, `runs/${ID}/work/make/a`);
    fs.symlinkSync(volume, path.join(s.home, 'runs', ID, 'work', 'volume'));
    fs.mkdirSync(path.join(s.home, 'worktrees', ID), { recursive: true });
    fs.symlinkSync(volume, path.join(s.home, 'worktrees', ID, 'volume'));
    await s.pass();
    assert.deepEqual(await foldersOf(s), { 'work/make': 'there -' });
  });

  test('a run whose folders do not read stays due, and none of them is said gone', async (c) => {
    if (process.getuid?.() === 0) return c.skip('root reads what a mode forbids');
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    put(s, `worktrees/${ID}/make/a`);
    await s.pass();
    const trees = path.join(s.home, 'worktrees', ID);
    fs.chmodSync(trees, 0o000);
    c.onTestFinished(() => fs.chmodSync(trees, 0o755));
    await run(s.door.products.lookAgain(ID));
    await s.pass();
    assert.deepEqual(await foldersOf(s), { 'worktree/make': 'there -' });
    assert.deepEqual(await run(s.door.products.due()), [ID]);
  });

  test('a run that was over before there were rows has them made by the next pass', async () => {
    const home = scratch('wf-folders-old-');
    const file = keyspaceFile(home);
    await openedAt(home, async (s) => {
      await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
      put(s, `worktrees/${ID}/make/a`);
      await s.over();
      await s.pass();
    });
    const db = new DatabaseSync(file);
    try {
      db.exec(`${NO_DAEMON_STATE} DROP TABLE factory_deletions; DROP INDEX product_folders_gone_index; DROP INDEX product_folders_former_index;
        ALTER TABLE product_folders DROP COLUMN run_gone; ALTER TABLE product_folders DROP COLUMN former_factory;
        DROP TABLE strays; DROP TABLE retention; ALTER TABLE runs DROP COLUMN letGo; ALTER TABLE runs DROP COLUMN folders_not_before; DROP TABLE run_folders; DROP TABLE rebuild_owed; DELETE FROM effect_sql_migrations WHERE migration_id > 29`);
    } finally {
      db.close();
    }
    await openedAt(home, async (s) => {
      assert.deepEqual(await foldersOf(s), {});
      assert.equal(await s.pass(), 1);
      assert.deepEqual(await foldersOf(s), { 'worktree/make': 'there -' });
    });
  });

  test('a run deleted takes its rows with it, and one made again under its id starts with none', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    put(s, `worktrees/${ID}/make/a`);
    await s.pass();
    await run(s.door.runs.forget(ID));
    assert.deepEqual(await run(s.ks.rows.all('SELECT 1 FROM run_folders')), []);
    fs.rmSync(path.join(s.home, 'worktrees'), { recursive: true, force: true });
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    await s.pass();
    assert.deepEqual(await foldersOf(s), {});
  });
});

describe('the sizes a sweep read', () => {
  const looked = async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    put(s, `worktrees/${ID}/make/a`);
    put(s, `worktrees/${ID}/make/node_modules/x`);
    s.left('make', { 'a.md': 'four' });
    await s.pass();
    return s;
  };
  const SIZES = { 'worktree/make': 10, 'dependencies/make': 700 };

  test('are on the rows, a second reading of the same writes nothing, and the run is not due again for them', async () => {
    const s = await looked();
    await measured(s, await swept(s, SIZES));
    assert.deepEqual(await foldersOf(s), { 'dependencies/make': 'there 700', 'worktree/make': 'there 10' });
    assert.deepEqual(await run(s.door.products.due()), []);
    const head = await run(s.ks.head);
    await measured(s, await swept(s, SIZES));
    assert.equal(await run(s.ks.head), head);
    assert.deepEqual(JSON.parse(JSON.stringify(await run(s.door.products.storage(ID)))), {
      products: { count: 1, size: 4 },
      byproducts: { count: 2, size: 710, unmeasured: 0 },
      uploads: { count: 0, size: 0, unmeasured: 0 },
    });
  });

  test('taken before the run moved are not written', async () => {
    const s = await looked();
    const stale = await swept(s, SIZES);
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true, { n: 2 }) })));
    await measured(s, stale);
    assert.deepEqual(await foldersOf(s), { 'dependencies/make': 'there -', 'worktree/make': 'there -' });
  });

  test('of installs cleared since the walk leave the row gone with its last size, and a clearing alone has it said gone', async () => {
    const s = await looked();
    await measured(s, await swept(s, SIZES));
    const read = await swept(s, { ...SIZES, 'dependencies/make': 900 });
    fs.rmSync(path.join(s.home, 'worktrees', ID, 'make', 'node_modules'), { recursive: true });
    await measured(s, read);
    assert.deepEqual(await foldersOf(s), { 'dependencies/make': 'gone 700', 'worktree/make': 'there 10' });
    fs.rmSync(path.join(s.home, 'worktrees', ID, 'make'), { recursive: true });
    await run(s.door.products.lookAgain(ID));
    await s.pass();
    assert.deepEqual(await foldersOf(s), { 'dependencies/make': 'gone 700', 'worktree/make': 'gone 10' });
    assert.equal((await run(s.door.products.storage(ID))).byproducts.count, 0);
  });

  test("a session's transcript has a row while the runtime names it, and an answer that did not come says nothing gone", async () => {
    const s = await looked();
    const task = stepAt('make', true).taskId;
    await measured(s, await swept(s, {}, [{ session: 's-1', task, size: 4096 }]));
    const rows = await run(s.ks.rows.all<{ name: string; task: string }>("SELECT name, task FROM run_folders WHERE kind = 'transcript'"));
    assert.deepEqual(
      rows.map((row) => ({ ...row })),
      [{ name: 's-1', task }],
    );
    await measured(s, await swept(s, {}, null));
    await run(s.door.products.lookAgain(ID));
    await s.pass();
    assert.equal((await foldersOf(s))['transcript/s-1'], 'there 4096');
    await measured(s, await swept(s, {}, []));
    assert.equal((await foldersOf(s))['transcript/s-1'], 'gone 4096');
  });
});

describe('what a step leaves in its work folder', () => {
  test('is counted as it signs off, what the run gave it and what its files folder holds left out, and again at another try', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: inFolder(s, 'make', { signed: false }) })));
    put(s, `runs/${ID}/work/make/given/inputs/mock.png`, 'given');
    put(s, `runs/${ID}/work/make/draft.md`, 'four');
    put(s, `runs/${ID}/work/make/deep/notes.md`, 'five5');
    put(s, `runs/${ID}/work/make/report.md`, 'named');
    await s.pass();
    assert.deepEqual(await leftOf(s), {}, 'a step at work has left nothing');
    s.left('make', { 'report.md': 'named' });
    await run(s.door.runs.rewrite(runOf({ make: inFolder(s, 'make') })));
    await s.pass();
    assert.deepEqual(await leftOf(s), { [stepAt('make', true).taskId]: { files: 2, size: 9 } });

    fs.rmSync(path.join(s.home, 'runs', ID, 'work', 'make', 'deep'), { recursive: true });
    await run(s.door.products.lookAgain(ID));
    await s.pass();
    assert.equal((await leftOf(s))[stepAt('make', true).taskId]?.files, 2, 'what it left is said of its sign-off');

    await run(s.door.runs.rewrite(runOf({ make: inFolder(s, 'make', { n: 2, minute: 5 }) })));
    await s.pass();
    assert.deepEqual(await leftOf(s), { [stepAt('make', true, { n: 2 }).taskId]: { files: 1, size: 4 } });
  });

  test('REFUSED: a name in it that does not read stops no listing of the files the step handed over, and the run stays due', async (c) => {
    if (process.getuid?.() === 0) return c.skip('root reads what a mode forbids');
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: inFolder(s, 'make') })));
    put(s, `runs/${ID}/work/make/data/a`);
    s.left('make', { 'report.md': 'named' });
    const data = path.join(s.home, 'runs', ID, 'work', 'make', 'data');
    fs.chmodSync(data, 0o000);
    c.onTestFinished(() => fs.chmodSync(data, 0o755));
    await s.pass();
    const kept = async () => (await run(s.door.products.storage(ID))).products;
    assert.deepEqual(await kept(), { count: 1, size: 5 });
    assert.deepEqual(await run(s.door.products.due()), [ID]);
    const head = await run(s.ks.head);
    await s.pass();
    assert.equal(await run(s.ks.head), head, 'a pass that finds the same writes nothing');
    fs.chmodSync(data, 0o755);
    await s.pass();
    assert.deepEqual(await leftOf(s), { [stepAt('make', true).taskId]: { files: 1, size: 1 } });
    assert.deepEqual(await run(s.door.products.due()), []);
  });

  test('by two steps of one folder is said once, on the last to sign off there, and what either named counts as kept', async () => {
    const s = await aStore();
    const steps = { draft: inFolder(s, 'draft'), edit: inFolder(s, 'edit', { folder: 'draft', minute: 5 }) };
    await run(s.door.runs.create(runOf(steps)));
    for (const name of ['one.md', 'two.md', 'left.md']) put(s, `runs/${ID}/work/draft/${name}`, name);
    s.left('draft', { 'one.md': 'one.md' });
    s.left('edit', { 'two.md': 'two.md' });
    await s.pass();
    assert.deepEqual(await leftOf(s), { [steps.edit.taskId]: { files: 1, size: 7 } });
  });
});
