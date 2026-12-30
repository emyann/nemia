/**
 * The products' rows followed on a real folder: the Run door over a keyspace in memory, or over a file where the store is one of before.
 * What a state moves to and what a listing writes of one row are proved (`contracts/product-state.contract.ts`,
 * `contracts/listing-due.contract.ts`); here is what the proofs do not reach: that the store asks them, what of a folder is a product, when
 * a run is looked at, what is announced, and what a kill leaves.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Scope } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { scratch } from 'test-kit/scratch';
import { aRun } from '../../test/run-walks.ts';
import type { ProductEvent, ProductPlace } from '../../contracts/product-state.contract.ts';
import { keyspaceFile, keyspaceIn, memoryKeyspace, type Keyspace } from '../keyspace/keyspace.store.ts';
import { RunId } from '../record/record.model.ts';
import { stepTaskId, type Run, type StepRecord } from '../record/record.ts';
import { runRecords } from '../runs/records.store.ts';
import { runPut } from '../runs/rows.store.ts';
import { RunDoor, runDoorChecked } from '../runs/runs.store.ts';
import { dropFiles } from './paths.store.ts';
import { productMove } from './products.ts';
import { productsOnce, RUNS_A_PASS } from './products.verb.ts';

const ROOT = scratch('wf-products-');
const ID = RunId.read('r-1');
const AT = '2026-12-30T10:00:00.000Z';
const run = Effect.runPromise;

/** The record of `step` at its try `n`, signed off where `signed`: what it named was collected. */
const stepAt = (step: string, signed: boolean, { n = 1, id = ID }: { readonly n?: number; readonly id?: string } = {}) => {
  const task = stepTaskId({ id }, step, n);
  const before = Array.from({ length: n - 1 }, (_, i) => ({ taskId: stepTaskId({ id }, step, i + 1) }));
  return {
    taskId: task,
    workspace: `/w/${task}`,
    ...(signed ? { handedOff: task } : {}),
    ...(before.length > 0 ? { tries: before.map((one) => ({ ...one, cause: 'retries' as const })) } : {}),
  } satisfies StepRecord;
};

/** A run whose steps are `steps`. */
const runOf = (steps: Run['steps'], id: string = ID) => ({ ...aRun(id), id: RunId.read(id), steps }) satisfies Run;

/** A store: its folder, its keyspace and the Run door over `through`, the keyspace itself unless a test stands between them. */
const storeOf = (ks: Keyspace, home = fs.mkdtempSync(path.join(ROOT, 's-')), through: Keyspace = ks) => {
  const door = runDoorChecked(runRecords(home, Effect.succeed(through), Effect.succeed(through)));
  const folder = (step: string, id: string = ID) => path.join(home, 'runs', id, 'artifacts', step);
  return {
    home,
    ks,
    door,
    folder,
    /** Files written in a step's files folder, by path. */
    left: (step: string, files: Readonly<Record<string, string>>, id: string = ID) => {
      fs.mkdirSync(folder(step, id), { recursive: true });
      for (const [rel, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(folder(step, id), rel)), { recursive: true });
        fs.writeFileSync(path.join(folder(step, id), rel), text);
      }
    },
    /** The closeout the run wrote of a step, naming `names` in its folder. */
    closed: (step: string, names: readonly string[]) =>
      fs.writeFileSync(
        path.join(folder(step), 'closeout.json'),
        JSON.stringify({ artifacts: [...names.map((name) => ({ path: path.join(folder(step), name) })), { name: 'a value', value: '1' }] }),
      ),
    /** The run over, as the run controller writes it. */
    over: (id: string = ID) => run(ks.within((tx) => runPut(tx, id, 'status', { state: 'finished', open: 0 }))),
    pass: (said?: Map<string, string>) => run(Effect.provideService(productsOnce(said), RunDoor, door)),
    /** Each folder with a row: `null` where it was not listed yet, else each path and its state. */
    rows: async (id: string = ID) =>
      Object.fromEntries(
        (await run(door.products.of(RunId.read(id)))).map(({ step, listedAt, products }) => [
          step,
          listedAt === null ? null : Object.fromEntries(products.map((p) => [p.path, p.state])),
        ]),
      ),
  };
};

type Store = ReturnType<typeof storeOf>;

const aStore = async () => storeOf(await run(memoryKeyspace()));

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
    const [folder] = await run(s.door.products.of(ID));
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
    const home = fs.mkdtempSync(path.join(ROOT, 'old-'));
    const file = keyspaceFile(home);
    const opened = async <A>(use: (s: Store) => Promise<A>) => {
      const scope = Scope.makeUnsafe();
      try {
        return await use(storeOf(await run(keyspaceIn(file, scope)), home));
      } finally {
        await run(Scope.close(scope, Exit.void));
      }
    };
    await opened(async (s) => {
      await run(s.door.runs.create(runOf({ make: stepAt('make', false), idle: stepAt('idle', false) })));
      s.left('make', { a: '1' });
      s.closed('make', ['a', 'gone.png']);
      fs.mkdirSync(s.folder('idle'));
      await s.over();
    });
    const db = new DatabaseSync(file);
    try {
      db.exec(`DROP INDEX runs_products_due_index; ALTER TABLE runs DROP COLUMN products_seen; DROP TABLE products; DROP TABLE product_folders;
        DELETE FROM effect_sql_migrations WHERE migration_id > 24`);
    } finally {
      db.close();
    }
    await opened(async (s) => {
      assert.deepEqual(await s.rows(), {}, 'not listed yet');
      assert.equal(await s.pass(), 1);
      assert.deepEqual(await s.rows(), { idle: {}, make: { a: 'kept', 'gone.png': 'lost' } });
    });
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
    assert.deepEqual(
      await run(s.door.products.of(ID)).then((all) => all.flatMap((f) => f.products.map((p) => [p.path, p.state, p.size]))),
      [
        ['a', 'removed', 4],
        ['gone.png', 'lost', null],
      ],
    );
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

/** A store with a run signed off whose files need two writes of rows, and two entries left beside its worktrees. */
const worldStore = async () => {
  const s = await aStore();
  await run(s.door.runs.create(runOf({ make: stepAt('make', true), more: stepAt('more', true) })));
  s.left('make', Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`f${i}`, ''])));
  s.left('more', { b: '1', 'c/d': '2' });
  fs.mkdirSync(path.join(s.home, 'worktrees', ID), { recursive: true });
  for (const name of ['one', 'two']) fs.writeFileSync(path.join(s.home, 'worktrees', ID, name), name);
  return s;
};

/** `act` on the store, its process gone once its `n`th transaction is written: whether it was cut there, else it ran whole. */
const stoppedAfter = (s: Store, n: number, act: (s: Store) => Effect.Effect<unknown, unknown>) =>
  new Promise<boolean>((resolve, reject) => {
    let commits = 0;
    const cut: Keyspace = {
      ...s.ks,
      within: (body) =>
        Effect.flatMap(s.ks.within(body), (answer) =>
          ++commits < n
            ? Effect.succeed(answer)
            : Effect.andThen(
                Effect.sync(() => resolve(true)),
                Effect.never,
              ),
        ),
    };
    run(act(storeOf(s.ks, s.home, cut))).then(() => resolve(false), reject);
  });

/** What is wrong with what the rows say, null where nothing is: each file there has a kept row and no other has, and all is listed. */
const wrongWith = async (s: Store) => {
  const kept = path.join(s.home, 'runs', ID, 'artifacts');
  const files = fs.existsSync(kept) ? fs.readdirSync(kept, { recursive: true, encoding: 'utf8' }) : [];
  const there = files.filter((f) => fs.statSync(path.join(kept, f)).isFile()).sort();
  const folders = await run(s.door.products.of(ID));
  const said = folders
    .flatMap((f) => f.products.filter((p) => p.state === 'kept').map((p) => path.join(f.step === '' ? '.beside-worktree' : f.step, p.path)))
    .sort();
  if (JSON.stringify(there) !== JSON.stringify(said)) return `${there.length} files are there, and ${said.length} are said kept`;
  if (folders.flatMap((f) => f.products).some((p) => p.state === 'lost')) return 'a file Nemia removed is said lost';
  return folders.length > 0 && folders.every((f) => f.listedAt !== null) ? null : 'a folder is not marked listed';
};

const pruned = (s: Store) => s.door.runs.dropFiles(ID);

/** The files of a run being removed, the removal `said` in its rows before or not. */
const removal = (said: boolean) => async () => {
  const s = await worldStore();
  fs.rmSync(s.folder('make'), { recursive: true });
  await s.pass();
  if (said) assert.equal(await stoppedAfter(s, 1, pruned), true);
  return {
    program: () => void dropFiles(s.home, ID),
    recovery: async () => void (await s.pass()),
    invariant: () => wrongWith(s),
  };
};

describe('killed at any of its writes, and finished by the next pass', () => {
  test.each([
    ['a listing', 2, (s: Store) => s.door.products.list(ID)],
    ['a prune of files not listed yet', 4, pruned],
  ] as const)('%s, cut after each of its transactions', async (_said, least, act) => {
    let cuts = 0;
    for (let n = 1, cut = true; cut; n++) {
      const s = await worldStore();
      cut = await stoppedAfter(s, n, act);
      await s.pass();
      assert.equal(await wrongWith(s), null, `cut after its transaction ${n}`);
      if (cut) cuts++;
    }
    assert.ok(cuts >= least, `${cuts} cuts`);
  });

  test('a prune of the files, cut at each file it removes', async () => {
    await exploreKills(removal(true));
  });

  test('REFUSED: a removal not written down before the bytes go', async () => {
    const found = await exploreKills(removal(false)).then(
      () => 'explored',
      (failed: unknown) => (failed instanceof NotExplored ? failed.verdict.status : Promise.reject(failed)),
    );
    assert.equal(found, 'broken');
  });

  test('a move of what was beside the worktrees, cut at each entry it moves', async () => {
    await exploreKills(async () => {
      const s = await worldStore();
      fs.rmSync(s.folder('make'), { recursive: true });
      await s.pass();
      return {
        program: () => void Effect.runSync(s.door.runs.keepBeside(ID, path.join(s.home, 'worktrees', ID), AT)),
        recovery: async () => void (await s.pass()),
        invariant: () => wrongWith(s),
      };
    });
  });
});
