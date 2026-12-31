/**
 * A delete beside the store's two clocks. The sweep that makes files and rows agree (`straysSettled`) never takes for strays the files a
 * delete of a run or a factory kept, nor those a delete cut short has still to remove, which the passes finish. And a run whose work folder
 * and transcripts its days announced or already took is deleted as any other, its products kept where asked.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { freshDiskMemory } from '../src/disk/disk.verb.ts';
import { factoryDeleted } from '../src/factory/deletion/deletion.verb.ts';
import { forgetRun } from '../src/forget/forget.verb.ts';
import { RunId } from '../src/record/record.model.ts';
import { workRemoved } from '../src/store-files/paths.store.ts';
import { aDeletionStore, ID, MILL } from './deletion-stage.ts';
import { eachTest } from './placed.ts';
import { DAY, FIRST, plantedAt, strayLinesOf, straysFound, sweptOn } from './strays-stage.ts';

const engine = eachTest(testEngine);

type Stage = Awaited<ReturnType<typeof aDeletionStore>>;

const KEPT = ['artifacts/make/pictures/one.png', 'artifacts/make/report.md'];

/** The sweeps of one daemon on `days`, each twice within the hour, since a run's folder is judged from the second that meets it. */
const sweptThrough = async (s: Stage, days: readonly number[]) => {
  const memory = freshDiskMemory();
  for (const day of days) for (const at of [day, day + 1 / 24]) await sweptOn(s, engine(), at, memory);
};

/** What the sweeps found of strays, and what the feed says of them. */
const strayed = async (s: Stage) => [await straysFound(s), await strayLinesOf(s)];

describe('the sweep of strays beside a delete', () => {
  test('files kept after their run, then their factory, was deleted are named by their rows: never found, never removed', async () => {
    const s = await aDeletionStore();
    await s.factory();
    for (const id of ['r-1', 'r-2']) await s.made(id, { factory: MILL });
    await s.run(forgetRun('r-1', { products: 'keep' }));
    await sweptThrough(s, [0, 8]);
    await s.run(factoryDeleted(MILL, { cancelRuns: false }));
    await s.passes();
    await sweptThrough(s, [9, 17, 25]);
    assert.deepEqual(await strayed(s), [[], []]);
    assert.deepEqual([s.onDisk('r-1'), s.onDisk('r-2')], [KEPT, KEPT]);
    const rows = await s.listed({ owner: 'removed', factory: MILL }, 'default');
    assert.deepEqual(
      rows.map((row) => row.state),
      ['kept', 'kept', 'kept', 'kept'],
    );
  });

  test.each(['keep', 'delete'] as const)(
    'a delete, --products %s, cut after each of its writes is no finding of a sweep before the pass that finishes it',
    async (products) => {
      let cuts = 0;
      for (let n = 1, cut = true; cut; n++) {
        const s = await aDeletionStore();
        await s.made();
        await s.pass();
        cut = await s.cutAfter(n, forgetRun(ID, { products }));
        await sweptThrough(s, [0, 8]);
        assert.deepEqual(await strayed(s), [[], []], `cut after its write ${n}`);
        const states = (await s.listed()).map((row) => row.state);
        assert.ok(!states.includes('lost'), `cut after its write ${n}: ${states.join(', ')}`);
        if (await s.there()) await s.run(forgetRun(ID, { products }));
        await s.passes();
        assert.deepEqual(s.onDisk(), products === 'keep' ? KEPT : [], `cut after its write ${n}`);
        if (cut) cuts++;
      }
      assert.ok(cuts >= 2, `${cuts} cuts`);
    },
  );
});

describe('the days of a finished run beside its delete', () => {
  /** A run over whose work folder and cache stand, its transcripts and folders announced to go. */
  const announced = async () => {
    const s = await aDeletionStore();
    await s.made();
    for (const rel of ['work/make/draft.md', 'cache/npm/x']) plantedAt(s, `runs/${ID}/${rel}`);
    await s.pass();
    await s.run(s.ks.within((tx) => tx.rows.run('UPDATE runs SET folders_not_before = ?', [FIRST + 7 * DAY])));
    return s;
  };

  /** The run deleted, its products kept: they alone stay and are listed, and nothing is said left. */
  const keepsItsProducts = async (s: Stage) => {
    const forgot = await s.run(forgetRun(ID, { products: 'keep' }));
    assert.deepEqual([forgot.kind, forgot.products], ['forgotten', { fate: 'keep', files: 2, bytes: 19 }]);
    assert.deepEqual(forgot.engine?.transcripts.left ?? [], []);
    await s.passes();
    assert.deepEqual([await s.there(), s.onDisk()], [false, KEPT]);
    assert.deepEqual(
      (await s.listed()).map((row) => [row.path, row.state]),
      [
        ['pictures/one.png', 'kept'],
        ['report.md', 'kept'],
      ],
    );
  };

  test('announced to go, its folders go with the delete', async () => {
    await keepsItsProducts(await announced());
  });

  test('gone already, its folders and transcripts are no error and no kept file', async () => {
    const s = await announced();
    const id = RunId.read(ID);
    const at = new Date(FIRST + 7 * DAY).toISOString();
    const stamp = async () => (await s.run(s.door.runs.stamp(id))) ?? '';
    assert.ok(await s.run(s.door.runs.letGo(id, { at, tasks: [], bytes: 7 }, await stamp())));
    await s.run(s.door.runs.prune(id, { at, worktrees: [], work: { at, bytes: 5 } }));
    await workRemoved(s.home, ID);
    await s.run(s.door.products.removed(ID, { kinds: ['work', 'cache', 'transcript'] }));
    assert.equal(fs.existsSync(path.join(s.home, 'runs', ID, 'work')), false);
    await keepsItsProducts(s);
  });
});
