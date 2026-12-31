/**
 * What a kill leaves of the products' rows, and that the next pass finishes it: a listing cut after each of its transactions, and the
 * two writes of Nemia's to the files themselves, a prune and a move of what was beside the worktrees, cut at each file (`exploreKills`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { productName, productsPaged } from '../src/store-files/product-list.store.ts';
import type { Keyspace } from '../src/keyspace/keyspace.store.ts';
import { runPut } from '../src/runs/rows.store.ts';
import { dropFiles } from '../src/store-files/paths.store.ts';
import { testEngine } from 'agent-runtime/testing';
import { aStore, ID, runOf, stepAt, storeOf, type Store } from './products-stage.ts';
import { DAY, FIRST, plantedAt, strayLinesOf, straysFound, sweptOn } from './strays-stage.ts';

const AT = '2026-12-30T10:00:00.000Z';
const run = Effect.runPromise;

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
  const folders = await s.folders();
  const said = folders
    .flatMap((f) => f.products.filter((p) => p.state === 'kept').map((p) => path.join(f.step === '' ? '.beside-worktree' : f.step, p.path)))
    .sort();
  if (JSON.stringify(there) !== JSON.stringify(said)) return `${there.length} files are there, and ${said.length} are said kept`;
  if (folders.flatMap((f) => f.products).some((p) => p.state === 'lost')) return 'a file Nemia removed is said lost';
  return folders.length > 0 && folders.every((f) => f.listedAt !== null) ? null : 'a folder is not marked listed';
};

/** A run whose step signed off in a work folder with a file left in it, a worktree beside, and what a sweep read of both. */
const folderStore = async () => {
  const s = await aStore();
  const workspace = path.join(s.home, 'runs', ID, 'work', 'make');
  await run(s.door.runs.create(runOf({ make: { ...stepAt('make', true), workspace } })));
  for (const at of [workspace, path.join(s.home, 'worktrees', ID, 'more')]) {
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, 'left.md'), 'left');
  }
  return s;
};

/** The sizes a sweep read of `s`' folders, written. */
const sized = (s: Store) =>
  Effect.gen(function* () {
    const stamp = (yield* s.door.products.holders()).runs.get(ID)?.stamp ?? '';
    const measure = { size: 4, files: 1 };
    yield* s.door.products.measured(ID, {
      stamp,
      sizes: new Map([
        ['work/make', measure],
        ['worktree/more', measure],
      ]),
      transcripts: [],
    });
  });

/** What the rows of the run's folders say, and what a reader is told of what was left. */
const foldersSaid = async (s: Store) => [
  JSON.stringify(
    await run(s.ks.rows.all('SELECT kind, name, state, size, left_task AS task, left_files AS files FROM run_folders ORDER BY kind, name')),
  ),
  [...(await run(s.door.products.workLeft(ID)))],
];

/** The files of a run being removed, its rows saying so, while a person opens each of them. */
const opened = async () => {
  const s = await worldStore();
  fs.rmSync(s.folder('make'), { recursive: true });
  await s.pass();
  assert.equal(await stoppedAfter(s, 1, pruned), true);
  return {
    program: () => void dropFiles(s.home, ID),
    recovery: async () => {
      for (const file of ['b', 'c/d'])
        await run(s.door.products.opened({ id: ID, step: 'more', path: file, told: () => Effect.succeed([]), listed: true }));
    },
    invariant: async () =>
      (await s.folders()).some((f) => f.products.some((p) => p.state === 'lost')) ? 'a file Nemia removed is said lost' : null,
  };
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

/** The product `b` of the step `more`, by its name. */
const oneProduct = async (s: Store) => {
  const rows = await run(productsPaged(s.ks, { factory: null, selected: { step: 'more' } }, null, 10));
  const row = rows.find((one) => one.path === 'b');
  assert.ok(row !== undefined);
  return productName(row);
};

/** A store whose run is over, its two files of `more` listed. */
const overStore = async () => {
  const s = await worldStore();
  fs.rmSync(s.folder('make'), { recursive: true });
  await s.over();
  await s.pass();
  return s;
};

/** The strays a kill is searched over: a file beside a step's own, and the worktrees of no run. */
const STRAYS = [
  { kind: 'step-file', name: `${ID}/more/stray.md`, at: `runs/${ID}/artifacts/more/stray.md` },
  { kind: 'run-worktrees', name: 'gone', at: 'worktrees/gone' },
] as const;

/** A store whose two strays were found 8 days before, their removal marked where `marked`. */
const strayStore = async (marked: boolean) => {
  const s = await overStore();
  plantedAt(s, STRAYS[0].at);
  for (const file of ['a.md', 'make/b.md', 'make/deep/c.md']) plantedAt(s, `${STRAYS[1].at}/${file}`);
  await sweptOn(s, testEngine(), 0);
  const looks = STRAYS.map(({ kind, name }) => ({ kind, name, size: 5, there: true, checkout: false, unread: false }));
  if (marked) assert.equal((await run(s.door.products.straysJudged(looks, 0, FIRST + 8 * DAY))).take.length, 2);
  return s;
};

/** What is wrong once a sweep took the strays, null where nothing is: bytes left, a finding left, or a removal not said once of each. */
const straysWrong = async (s: Store) => {
  const left = STRAYS.filter(({ at }) => fs.existsSync(path.join(s.home, at)));
  if (left.length > 0) return `${left[0]?.at} is there`;
  if ((await straysFound(s)).length > 0) return 'a finding is left';
  const notes = (await strayLinesOf(s)).flatMap(({ reason, note }) => (reason === 'StrayFilesRemoved' ? [note] : [])).join(' ');
  const times = STRAYS.map(({ at }) => notes.split(at).length - 1);
  return times.every((n) => n === 1) ? null : `said removed ${times.join(' and ')} times`;
};

/** The bytes of the strays going, their removal `marked` in their rows before or not, and a sweep of a new daemon after. */
const straysGoing = (marked: boolean) => async () => {
  const s = await strayStore(marked);
  return {
    program: () => {
      for (const { at } of STRAYS) fs.rmSync(path.join(s.home, at), { recursive: true });
    },
    recovery: async () => void (await sweptOn(s, testEngine(), 8)),
    invariant: () => straysWrong(s),
  };
};

describe('killed at any of its writes, and finished by the next pass', () => {
  test('a removal of strays, cut at each entry it removes, ends with the bytes gone, no finding and each said removed once', async () => {
    await exploreKills(straysGoing(true));
  });

  test('a sweep that removes strays, cut after each of its transactions, ends the same', async () => {
    let cuts = 0;
    for (let n = 1, cut = true; cut; n++) {
      const s = await strayStore(false);
      cut = await stoppedAfter(s, n, (at) => Effect.promise(() => sweptOn(at, testEngine(), 8)));
      await sweptOn(s, testEngine(), 8);
      assert.equal(await straysWrong(s), null, `cut after its transaction ${n}`);
      if (cut) cuts++;
    }
    assert.ok(cuts >= 4, `${cuts} cuts`);
  });

  test('REFUSED: the bytes of strays gone before their removal is marked', async () => {
    const found = await exploreKills(straysGoing(false)).then(
      () => 'explored',
      (failed: unknown) => (failed instanceof NotExplored ? failed.verdict.status : Promise.reject(failed)),
    );
    assert.equal(found, 'broken');
  });

  test('a person removing one file, cut after each of its transactions and at the file itself, ends removed and never lost', async () => {
    for (const n of [1, 2]) {
      const s = await overStore();
      const name = await oneProduct(s);
      assert.equal(await stoppedAfter(s, n, (at) => at.door.products.remove(name)), true);
      await s.pass();
      assert.equal(await wrongWith(s), null, `cut after its transaction ${n}`);
      assert.equal((await s.rows()).more?.b, 'removed');
    }
    await exploreKills(async () => {
      const s = await overStore();
      const name = await oneProduct(s);
      assert.equal(await stoppedAfter(s, 1, (at) => at.door.products.remove(name)), true);
      return {
        program: () => fs.unlinkSync(path.join(s.folder('more'), 'b')),
        recovery: async () => void (await s.pass()),
        invariant: () => wrongWith(s),
      };
    });
  });

  test('a run opened again once a removal of its file was asked keeps the file', async () => {
    const s = await overStore();
    const name = await oneProduct(s);
    assert.equal(await stoppedAfter(s, 1, (at) => at.door.products.remove(name)), true);
    await run(s.ks.within((tx) => runPut(tx, ID, 'status', { open: 1 })));
    await s.pass();
    assert.equal((await s.rows()).more?.b, 'kept');
    assert.equal(await wrongWith(s), null);
  });

  test.each([
    ['a listing', 2, (s: Store) => s.door.products.list(ID, () => Effect.succeed([]))],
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

  test('a look at the folders and the sizes of a sweep, cut after each transaction, leave what an uncut pass and sweep do', async () => {
    const whole = await folderStore();
    await whole.pass();
    await run(sized(whole));
    const uncut = await foldersSaid(whole);
    for (const [least, act] of [
      [2, (s: Store) => s.door.products.list(ID, () => Effect.succeed([]))],
      [1, sized],
    ] as const) {
      let cuts = 0;
      for (let n = 1, cut = true; cut; n++) {
        const s = await folderStore();
        if (act === sized) await s.pass();
        cut = await stoppedAfter(s, n, act);
        await s.pass();
        await run(sized(s));
        assert.deepEqual(await foldersSaid(s), uncut, `cut after its transaction ${n}`);
        if (cut) cuts++;
      }
      assert.ok(cuts >= least, `${cuts} cuts`);
    }
  });

  test('a prune of the files, cut at each file it removes', async () => {
    await exploreKills(removal(true));
  });

  test('a prune of the files, each opened wherever the removal was cut, says none lost', async () => {
    await exploreKills(opened);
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
