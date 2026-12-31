/**
 * What becomes of a run's files when it is deleted (`nemia delete runs/<id>`, `--products`): all of them gone, or the ones its steps
 * produced kept with their rows and everything else gone; a second delete, a listing that does not read, and a removal cut short.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { productName } from '../src/store-files/product-list.store.ts';
import { forgetRun } from '../src/forget/forget.verb.ts';
import { runOf, stepAt } from './products-stage.ts';
import { aDeletionStore, ID } from './deletion-stage.ts';

const KEPT = ['artifacts/make/pictures/one.png', 'artifacts/make/report.md'];

describe('a run deleted, its files with it or kept', () => {
  test('its files go with it where nothing is said: nothing under its folder, and no row of a file', async () => {
    const s = await aDeletionStore();
    await s.made();
    const forgot = await s.run(forgetRun(ID));
    assert.deepEqual([forgot.kind, forgot.products], ['forgotten', { fate: 'delete', files: 2, bytes: 19 }]);
    assert.deepEqual(s.onDisk(), []);
    assert.deepEqual(await s.listed(), []);
  });

  test('its products kept, unlisted before: they alone stay on the disk, listed as files whose run is gone', async () => {
    const s = await aDeletionStore();
    await s.made();
    fs.mkdirSync(path.join(s.home, 'runs', ID, 'inputs'), { recursive: true });
    fs.writeFileSync(path.join(s.home, 'runs', ID, 'inputs', 'card.md'), 'the card');
    const forgot = await s.run(forgetRun(ID, { products: 'keep' }));
    assert.deepEqual([forgot.kind, forgot.products], ['forgotten', { fate: 'keep', files: 2, bytes: 19 }]);
    assert.equal(await s.there(), false);
    assert.deepEqual(s.onDisk(), KEPT);
    assert.deepEqual(
      (await s.listed({ owner: 'removed' })).map((one) => [one.run, one.path, one.state]),
      [
        [ID, 'pictures/one.png', 'kept'],
        [ID, 'report.md', 'kept'],
      ],
    );
  });

  test('a kept file removed from the list goes with its row, and the last with the folders above it', async () => {
    const s = await aDeletionStore();
    await s.made();
    await s.run(forgetRun(ID, { products: 'keep' }));
    for (const row of await s.listed({ owner: 'removed' })) await s.run(s.door.products.remove(productName(row)));
    assert.deepEqual(await s.listed(), []);
    assert.equal(fs.existsSync(path.join(s.home, 'runs', ID)), false);
  });

  test('deleted again, whatever is said of its files, it still has those kept the first time', async () => {
    const s = await aDeletionStore();
    await s.made();
    await s.run(forgetRun(ID, { products: 'keep' }));
    assert.equal((await s.run(forgetRun(ID, { products: 'delete' }))).kind, 'missing');
    assert.deepEqual(s.onDisk(), KEPT);
    assert.equal((await s.listed({ owner: 'removed' })).length, 2);
  });

  test('REFUSED: a delete that keeps, where a folder of its files does not read, removes nothing', async () => {
    const s = await aDeletionStore();
    await s.made();
    const folder = path.join(s.home, 'runs', ID, 'artifacts', 'make', 'pictures');
    fs.chmodSync(folder, 0o000);
    try {
      const refused = await s.refused(forgetRun(ID, { products: 'keep' }));
      assert.equal(refused?._tag, 'Conflict');
      assert.equal(await s.there(), true);
      assert.ok(fs.existsSync(path.join(s.home, 'runs', ID, 'artifacts', 'make', 'closeout.json')));
    } finally {
      fs.chmodSync(folder, 0o755);
    }
  });

  test.each(['keep', 'delete'] as const)('cut after each of its writes, --products %s is finished by the next pass', async (products) => {
    let cuts = 0;
    for (let n = 1, cut = true; cut; n++) {
      const s = await aDeletionStore();
      await s.made();
      cut = await s.cutAfter(n, forgetRun(ID, { products }));
      if (await s.there()) await s.run(forgetRun(ID, { products }));
      await s.passes();
      assert.deepEqual(s.onDisk(), products === 'keep' ? KEPT : [], `cut after its write ${n}`);
      assert.equal((await s.listed()).length, products === 'keep' ? 2 : 0, `cut after its write ${n}`);
      if (cut) cuts++;
    }
    assert.ok(cuts >= 2, `${cuts} cuts`);
  });

  test('REFUSED: a new run under a name whose files are still kept', async () => {
    const s = await aDeletionStore();
    await s.made();
    await s.run(forgetRun(ID, { products: 'keep' }));
    assert.equal((await s.refused(s.door.runs.create(runOf({ make: stepAt('make', false) }))))?._tag, 'AlreadyExists');
  });
});
