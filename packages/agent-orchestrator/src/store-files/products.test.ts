/**
 * The products' rows followed on a real folder: the Run door over a keyspace in memory, or over a file where the store is one of before.
 * What a state moves to and what a listing writes of one row are proved (`contracts/product-state.contract.ts`,
 * `contracts/listing-due.contract.ts`); here is what the proofs do not reach: that the store asks them, what of a folder is a product, when
 * a run is looked at and what is announced. What a kill leaves is `test/products-kills.test.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { aStore, ID, openedAt, runOf, stepAt, storeOf, type Store } from '../../test/products-stage.ts';
import { plantedAt, straysFound, sweptOn } from '../../test/strays-stage.ts';
import type { ProductEvent, ProductPlace } from '../../contracts/product-state.contract.ts';
import { keyspaceFile, memoryKeyspace, type Keyspace } from '../keyspace/keyspace.store.ts';
import { runPut } from '../runs/rows.store.ts';
import { productMove } from './products.ts';
import { RUNS_A_PASS } from './products.verb.ts';
import { NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';

const AT = '2026-12-30T10:00:00.000Z';
const run = Effect.runPromise;

/** What the pass writes of a try of `step` that ended. */
const ended = (step: string, n = 1) => ({
  tries: [
    {
      step,
      try: n,
      ended: true,
      agent: null,
      day: null,
      ranMs: null,
      checkMs: null,
      costUsd: null,
      inputTokens: null,
      outputTokens: null,
      cacheReadTokens: null,
      cacheWriteTokens: null,
      uncachedTokens: null,
      toolCalls: null,
      verdict: null,
      gateWaitMs: null,
      denials: null,
      doc: null,
    },
  ],
  checks: [],
});

/** The try of `step` ended, as the pass settles it, its run's record as it was. */
const settled = async (s: Store, step: string) => {
  const judged = await run(s.door.runs.read(ID));
  await run(s.door.runs.settle(judged, { write: false, asks: [], rounds: [], rows: ended(step) }));
};

const headOf = (s: Store) => run(s.ks.head);
const changesOf = (s: Store) =>
  Effect.runPromise(
    Effect.map(s.ks.rows.all<{ kind: string; name: string }>('SELECT kind, name FROM changes ORDER BY revision'), (all) =>
      all.map(({ kind, name }) => ({ kind, name })),
    ),
  );

describe('what is a product', () => {
  test('each file a step leaves has a row, named or not, at any depth; what the run writes there and a link have none', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', {
      'shot.png': 'one',
      'report/page.html': 'two',
      'notes.md': 'three',
      'report/deep/raw.json': 'four',
      'report/given/kept.txt': 'five',
      'given/from/plan/spec.md': 'x',
      'checks/unit/check.log': 'x',
    });
    s.closed('make', ['shot.png', 'report/page.html']);
    fs.symlinkSync(path.join(s.folder('make'), 'shot.png'), path.join(s.folder('make'), 'link.png'));
    assert.equal(await s.pass(), 1);
    assert.deepEqual(await s.rows(), {
      make: {
        'notes.md': 'kept',
        'report/deep/raw.json': 'kept',
        'report/given/kept.txt': 'kept',
        'report/page.html': 'kept',
        'shot.png': 'kept',
      },
    });
    const [folder] = await s.folders();
    const shot = folder?.products.find((p) => p.path === 'shot.png');
    assert.deepEqual([shot?.size, shot?.writtenMs], [3, Math.trunc(fs.lstatSync(path.join(s.folder('make'), 'shot.png')).mtimeMs)]);
  });

  test("a folder that a node with no task wrote is listed once the run is over, and the run's owner is held by its revision", async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true), all: { taskId: null } })));
    s.left('make', { a: '1' });
    s.left('all', { 'parts.json': '[]' });
    await s.pass();
    assert.deepEqual(await s.rows(), { make: { a: 'kept' } });
    await s.over();
    await s.pass();
    assert.deepEqual(await s.rows(), { make: { a: 'kept' }, all: { 'parts.json': 'kept' } });
    const owners = await run(
      s.ks.rows.all('SELECT DISTINCT f.run_created = r.created_revision AS same FROM product_folders f JOIN runs r ON r.name = f.run'),
    );
    assert.deepEqual(
      owners.map((o) => ({ ...o })),
      [{ same: 1 }],
    );
  });
});

describe('when a folder is listed', () => {
  test("a step at work is not; one that signed off is, while its check runs, and again once the check ended: the check's file has a row", async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', false) })));
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', false) })));
    s.left('make', { a: '1' });
    assert.equal(await s.pass(), 0);
    assert.deepEqual(await s.rows(), {}, 'not listed yet, which no empty folder reads as');
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true) })));
    await s.pass();
    assert.deepEqual(await s.rows(), { make: { a: 'kept' } });
    s.left('make', { 'checked.png': '2' });
    await s.pass();
    assert.deepEqual(await s.rows(), { make: { a: 'kept' } }, 'the check is at work still');
    await settled(s, 'make');
    await s.pass();
    assert.deepEqual(await s.rows(), { make: { a: 'kept', 'checked.png': 'kept' } });
  });

  test('another try is listed at its own: a file it replaced by another goes, one its closeout names that is gone is lost', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', { 'old.png': '1', 'both.png': '1' });
    await s.pass();
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true, { n: 2 }) })));
    fs.rmSync(path.join(s.folder('make'), 'old.png'));
    s.left('make', { 'new.png': '2' });
    s.closed('make', ['new.png', 'gone.png']);
    await s.pass();
    assert.deepEqual(await s.rows(), { make: { 'both.png': 'kept', 'gone.png': 'lost', 'new.png': 'kept' } });
  });

  test('a try that ended without signing off is owed nothing by the closeout of the try before it', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', { 'shot.png': '1' });
    s.closed('make', ['shot.png', 'never.png']);
    await s.pass();
    assert.deepEqual(await s.rows(), { make: { 'never.png': 'lost', 'shot.png': 'kept' } });
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', false, { n: 2 }) })));
    fs.rmSync(path.join(s.folder('make'), 'shot.png'));
    await s.over();
    await s.pass();
    assert.deepEqual(await s.rows(), { make: {} });
  });

  test('the folder of a node with no task is listed again once a run that went on after its end is over again', async () => {
    const s = await aStore();
    const all = { taskId: null };
    await run(s.door.runs.create(runOf({ make: stepAt('make', true), all })));
    s.left('all', { 'parts.json': '[]' });
    await s.over();
    await s.pass();
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true, { n: 2 }), all })));
    s.left('all', { 'parts.json': '[1]', 'more.json': '[]' });
    await s.over();
    assert.equal(await s.pass(), 1);
    const sizes = (await s.folders()).flatMap((f) => (f.step === 'all' ? f.products.map((p) => [p.path, p.size]) : []));
    assert.deepEqual(sizes, [
      ['more.json', 2],
      ['parts.json', 3],
    ]);
    assert.equal(await s.pass(), 0);
  });

  test('a second pass writes nothing, and a listing of many files is announced once, under its run', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', Object.fromEntries(Array.from({ length: 1200 }, (_, i) => [`f${i}`, String(i)])));
    const before = await changesOf(s);
    assert.equal(await s.pass(), 1);
    assert.deepEqual((await changesOf(s)).slice(before.length), [{ kind: 'runs', name: ID }]);
    assert.equal(Object.keys((await s.rows()).make ?? {}).length, 1200);
    const head = await headOf(s);
    assert.equal(await s.pass(), 0);
    assert.equal(await headOf(s), head);
    assert.deepEqual(await run(s.door.products.due()), []);
  });

  test('a run written while it is listed is looked at again', async () => {
    const ks = await run(memoryKeyspace());
    let written = false;
    const between: Keyspace = {
      ...ks,
      within: (body) =>
        Effect.suspend(() => {
          if (written) return ks.within(body);
          written = true;
          return Effect.andThen(
            ks.within((tx) => runPut(tx, ID, 'status', {})),
            ks.within(body),
          );
        }),
    };
    const s = storeOf(ks);
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', { a: '1' });
    const raced = storeOf(ks, s.home, between);
    assert.equal(await raced.pass(), 1);
    assert.deepEqual(await run(s.door.products.due()), [ID]);
    assert.equal(await s.pass(), 0);
    assert.deepEqual(await run(s.door.products.due()), []);
  });
});

describe('the runs of a pass', () => {
  test('more runs than one pass lists: those at work first, and the next pass goes on', async () => {
    const s = await aStore();
    const names = Array.from({ length: RUNS_A_PASS + 2 }, (_, i) => `r-${String(i).padStart(2, '0')}`);
    for (const name of names) {
      await run(s.door.runs.create(runOf({ make: stepAt('make', true, { id: name }) }, name)));
      s.left('make', { a: name }, name);
      if (name !== names.at(-1)) await s.over(name);
    }
    assert.equal(await s.pass(), RUNS_A_PASS);
    assert.deepEqual(await run(s.door.products.due()), names.slice(RUNS_A_PASS - 1, -1));
    assert.equal(await s.pass(), 2);
    assert.deepEqual(await run(s.door.products.due()), []);
  });

  test('a run whose folder does not read stays due, is said once, and stops no other', async (c) => {
    if (process.getuid?.() === 0) return c.skip('root reads what a mode forbids');
    const s = await aStore();
    for (const name of ['r-a', 'r-b']) {
      await run(s.door.runs.create(runOf({ make: stepAt('make', true, { id: name }) }, name)));
      s.left('make', { a: name }, name);
    }
    fs.chmodSync(s.folder('make', 'r-a'), 0o000);
    c.onTestFinished(() => fs.chmodSync(s.folder('make', 'r-a'), 0o755));
    const said = new Map<string, string>();
    assert.equal(await s.pass(said), 1);
    assert.deepEqual([...said.keys()], ['r-a']);
    assert.deepEqual([await s.rows('r-a'), await s.rows('r-b')], [{}, { make: { a: 'kept' } }]);
    assert.deepEqual(await run(s.door.products.due()), ['r-a']);
    fs.chmodSync(s.folder('make', 'r-a'), 0o755);
    assert.equal(await s.pass(said), 1);
    assert.deepEqual([...said.keys()], []);
  });

  test('a run that was over before the rows is filled by the same pass: its files, an empty folder said empty, a named file gone lost', async () => {
    const home = scratch('wf-products-old-');
    const file = keyspaceFile(home);
    await openedAt(home, async (s) => {
      await run(s.door.runs.create(runOf({ make: stepAt('make', true), idle: stepAt('idle', false) })));
      s.left('make', { a: '1' });
      s.closed('make', ['a', 'gone.png']);
      fs.mkdirSync(s.folder('idle'));
      await s.over();
    });
    const db = new DatabaseSync(file);
    try {
      db.exec(`${NO_DAEMON_STATE} DROP INDEX runs_products_due_index; ALTER TABLE runs DROP COLUMN products_seen; DROP TABLE products; DROP TABLE product_folders; DROP TABLE run_folders; DROP TABLE factory_deletions; DROP TABLE rebuild_owed; DROP TABLE strays; DROP TABLE retention; ALTER TABLE runs DROP COLUMN letGo; ALTER TABLE runs DROP COLUMN folders_not_before;
        DELETE FROM effect_sql_migrations WHERE migration_id > 26`);
    } finally {
      db.close();
    }
    await openedAt(home, async (s) => {
      const kept = [path.join(s.folder('make'), 'a'), plantedAt(s, `worktrees/${ID}/make/b.md`)];
      for (const day of [0, 8]) await sweptOn(s, testEngine(), day);
      assert.deepEqual([await s.rows(), await straysFound(s)], [{}, []], 'not listed yet, and no sweep judges it');
      assert.ok(kept.every((at) => fs.existsSync(at)));
      assert.equal(await s.pass(), 1);
      assert.deepEqual(await s.rows(), { idle: {}, make: { a: 'kept', 'gone.png': 'lost' } });
    });
  });
});

/** `s` whose door does `act` once, `before` or `after` its write at `n`, from 0. */
const acting = (s: Store, when: 'before' | 'after', n: number, act: () => Promise<unknown>) => {
  let writes = 0;
  const acted = Effect.promise(() => act());
  return storeOf(s.ks, s.home, {
    ...s.ks,
    within: (body) =>
      Effect.suspend(() => {
        if (writes++ !== n) return s.ks.within(body);
        return when === 'before' ? Effect.andThen(acted, s.ks.within(body)) : Effect.tap(s.ks.within(body), () => acted);
      }),
  });
};

/** A run of two steps with files, said pruned of them, as `nemia prune --artifacts` says before any goes. */
const saidPruned = async () => {
  const s = await aStore();
  await run(s.door.runs.create(runOf({ make: stepAt('make', true), more: stepAt('more', true) })));
  s.left('make', { a: '1' });
  s.left('more', { b: '2' });
  const pruned = JSON.stringify({ at: AT, worktrees: [], artifacts: { at: AT, bytes: 2 } });
  await run(s.ks.within((tx) => runPut(tx, ID, 'pruned', { pruned })));
  return s;
};

describe('two listings of a run at once', () => {
  const REMOVED = { make: { a: 'removed' }, more: { b: 'removed' } };

  test('the files removed between what a listing saw and its write are said removed', async () => {
    const s = await saidPruned();
    await acting(s, 'before', 0, () => run(s.door.runs.dropFiles(ID))).pass();
    assert.deepEqual(await s.rows(), REMOVED);
  });

  test.each([
    ['before', 0],
    ['after', 0],
    ['after', 1],
    ['before', 2],
  ] as const)('a listing taken while Nemia removes the files, %s its write %i, hides no file gone after it', async (when, n) => {
    const s = await saidPruned();
    await run(acting(s, when, n, s.pass).door.runs.dropFiles(ID));
    assert.deepEqual(await s.rows(), REMOVED);
    await s.pass();
    assert.deepEqual(await run(s.door.products.due()), []);
  });
});

describe('what Nemia does to the files', () => {
  test('nemia prune --artifacts has every kept row say removed, its size kept, and a lost one stays lost', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', { a: 'four' });
    s.closed('make', ['a', 'gone.png']);
    assert.equal(await run(s.door.runs.dropFiles(ID)), null);
    assert.equal(fs.existsSync(s.folder('make')), false);
    assert.deepEqual(await s.folders().then((all) => all.flatMap((f) => f.products.map((p) => [p.path, p.state, p.size]))), [
      ['a', 'removed', 4],
      ['gone.png', 'lost', null],
    ]);
    assert.equal(await s.pass(), 0);
  });

  test('a removal that could not finish leaves the files still there kept', async (c) => {
    if (process.getuid?.() === 0) return c.skip('root removes what a mode forbids');
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true), other: stepAt('other', true) })));
    s.left('make', { 'stuck/a': '1' });
    s.left('other', { b: '2' });
    fs.chmodSync(path.join(s.folder('make'), 'stuck'), 0o555);
    c.onTestFinished(() => fs.chmodSync(path.join(s.folder('make'), 'stuck'), 0o755));
    assert.match((await run(s.door.runs.dropFiles(ID))) ?? '', /EACCES/);
    const there = fs.existsSync(path.join(s.folder('other'), 'b'));
    assert.deepEqual(await s.rows(), { make: { 'stuck/a': 'kept' }, other: { b: there ? 'kept' : 'removed' } });
  });

  test("what a prune moves in from beside the worktrees has rows, those of a second move with the first's", async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: { taskId: null } })));
    const within = path.join(s.home, 'worktrees', ID);
    const moved = async (name: string, at: string) => {
      fs.mkdirSync(within, { recursive: true });
      fs.writeFileSync(path.join(within, name), name);
      await run(s.door.runs.keepBeside(ID, within, at));
      await s.pass();
    };
    await moved('notes.md', AT);
    await moved('more.md', '2026-12-30T11:00:00.000Z');
    assert.deepEqual(await s.rows(), { '': { '2026-12-30T10-00-00-000Z/notes.md': 'kept', '2026-12-30T11-00-00-000Z/more.md': 'kept' } });
    await run(s.door.runs.dropFiles(ID));
    assert.deepEqual(Object.values((await s.rows())[''] ?? {}), ['removed', 'removed']);
  });

  test('a run deleted takes its rows with it, and one made again under its id has folders of its own', async () => {
    const s = await aStore();
    const made = async () => {
      await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
      s.left('make', { a: '1' });
      await s.pass();
      return run(s.ks.rows.all<{ id: number; created: number }>('SELECT id, run_created AS created FROM product_folders'));
    };
    const [first, ...none] = await made();
    await run(s.door.runs.forget(ID));
    for (const table of ['products', 'product_folders']) assert.deepEqual(await run(s.ks.rows.all(`SELECT 1 FROM ${table}`)), []);
    const [second, ...more] = await made();
    assert.deepEqual([none, more], [[], []]);
    assert.ok(first && second && second.id > first.id && second.created > first.created);
  });
});

describe('the store against the machine', () => {
  const EVENTS: Readonly<Record<ProductEvent, true>> = { found: true, missed: true, gone: true, removed: true };
  const PLACES: Readonly<Record<ProductPlace, true>> = { none: true, kept: true, removed: true, lost: true };
  const rows = (Object.keys(PLACES) as ProductPlace[]).flatMap((from) =>
    (Object.keys(EVENTS) as ProductEvent[]).map((event) => [from, event] as const),
  );

  test.each(rows)('a product at %s, %s, is where the machine says', async (from, event) => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', {});
    await s.pass();
    await run(
      s.ks.within((tx) =>
        Effect.gen(function* () {
          if (from !== 'none')
            yield* tx.rows.run('INSERT INTO products (folder, path, size, state) SELECT id, ?, 1, ? FROM product_folders', ['a', from]);
          yield* tx.rows.run('UPDATE product_folders SET try = 0');
          yield* runPut(
            tx,
            ID,
            'pruned',
            event === 'removed' ? { pruned: JSON.stringify({ at: AT, worktrees: [], artifacts: { at: AT, bytes: 1 } }) } : {},
          );
        }),
      ),
    );
    if (event === 'found') s.left('make', { a: '1' });
    s.closed('make', event === 'missed' ? ['a'] : []);
    await s.pass();
    const move = productMove(from, event);
    const to = move.kind === 'edge' ? move.to : from;
    const unseen = from === 'none' && event === 'removed';
    assert.deepEqual(await s.rows(), { make: to === 'none' || unseen ? {} : { a: to } });
  });
});
