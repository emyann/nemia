/**
 * A factory's delete cut short: its process gone after each write of it, by either door, then the next passes. At every cut the factory's
 * row is there while a run of it is, and a file on the disk of a run that is gone has a row that says it kept; and the passes end it as
 * one that was never cut.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { factoryDeleted, factoryDeletion, factoryDeletionsOnce } from '../src/factory/deletion/deletion.verb.ts';
import { aDeletionStore, MILL } from './deletion-stage.ts';

const RUNS = ['r-1', 'r-2'];
type Stage = Awaited<ReturnType<typeof aDeletionStore>>;

/** What is wrong with the store at a cut, null where nothing is. */
const wrongAt = async (s: Stage) => {
  const there = (await s.run(s.factories.factories.list())).includes(MILL);
  const rows = new Set((await s.listed({ owner: 'removed' })).map((row) => `${row.run} artifacts/make/${row.path}`));
  for (const id of RUNS) {
    if (await s.there(id)) {
      if (!there) return `the factory is gone and its run ${id} is not`;
    } else
      for (const file of s.onDisk(id).filter((one) => !one.endsWith('closeout.json')))
        if (!rows.has(`${id} ${file}`)) return `${file} of ${id} is there with no row`;
  }
  return null;
};

test.each(['keep', 'delete'] as const)(
  "a factory's delete, --products %s, cut after each of its writes, is finished by the next passes",
  async (products) => {
    let cuts = 0;
    for (let n = 1, cut = true; cut; n++) {
      const s = await aDeletionStore();
      await s.factory();
      for (const id of RUNS) await s.made(id, { factory: MILL });
      cut = await s.cutAfter(n, Effect.andThen(factoryDeleted(MILL, { products, cancelRuns: false }), factoryDeletionsOnce()));
      if (products === 'keep') assert.equal(await wrongAt(s), null, `cut after its write ${n}`);
      await s.passes();
      await s.passes();
      const over = await s.run(factoryDeletion(MILL));
      const kept = products === 'keep' ? 4 : 0;
      assert.deepEqual([over.state, over.runs, over.kept.files], ['removed', { removed: 2, left: 0 }, kept], `cut after its write ${n}`);
      assert.equal((await s.listed({ owner: 'removed' }, 'default')).length, kept, `cut after its write ${n}`);
      assert.equal(RUNS.flatMap((id) => s.onDisk(id)).length, kept, `cut after its write ${n}`);
      if (cut) cuts++;
    }
    assert.ok(cuts > 8, `${cuts} cuts`);
  },
);
