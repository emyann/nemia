/**
 * A factory's delete (`nemia delete factories/<name>`): asked, refused for a run not finished, with the runs cancelled first, carried out
 * by the sweep's passes, and what is left of its files. Which step comes next is proved (`contracts/factory-deletion.contract.ts`); what is
 * held here is that a pass does it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { aDeletionStore, MILL } from '../../../test/deletion-stage.ts';
import { runOf } from '../../../test/products-stage.ts';
import { forgetRun } from '../../forget/forget.verb.ts';
import { RunId } from '../../record/record.model.ts';
import { stepTaskId } from '../../record/record.ts';
import { engineOf, EngineService } from '../../runtime-client.ts';
import { productName } from '../../store-files/product-list.store.ts';
import { FactoryName } from '../factory.model.ts';
import { factoryDeleted, factoryDeletion, REMOVED_A_PASS } from './deletion.verb.ts';

const asked = (how: Partial<Parameters<typeof factoryDeleted>[1]> = {}) => factoryDeleted(MILL, { cancelRuns: false, ...how });

type Stage = Awaited<ReturnType<typeof aDeletionStore>>;

/** A store with the factory and two runs of it over, each with two files, and a run of the default factory. */
const milled = async () => {
  const s = await aDeletionStore();
  await s.factory();
  for (const id of ['r-1', 'r-2']) await s.made(id, { factory: MILL });
  await s.made('r-3');
  return s;
};

const factoryThere = async (s: Stage) => (await s.run(s.factories.factories.list())).includes(MILL);

describe('a factory deleted', () => {
  test('its files kept unless said: its runs, its row and its folder go, and its files are listed under the default factory', async () => {
    const s = await milled();
    const folder = path.join(s.home, 'factories', MILL);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'words.md'), 'The instruction.');
    const first = await s.run(asked());
    assert.deepEqual([first.state, first.products, first.runs], ['removing', 'keep', { removed: 0, left: 2 }]);
    assert.equal(await factoryThere(s), true);
    await s.passes();
    const over = await s.run(factoryDeletion(MILL));
    assert.deepEqual(
      [over.state, over.runs, over.kept, over.keptIn, over.waiting],
      ['removed', { removed: 2, left: 0 }, { files: 4, bytes: 38 }, 'default', []],
    );
    assert.deepEqual([await factoryThere(s), await s.there('r-1'), await s.there('r-3')], [false, false, true]);
    assert.equal(fs.existsSync(folder), false);
    const kept = await s.listed({ owner: 'removed', factory: MILL }, 'default');
    assert.deepEqual([kept.length, (await s.listed({}, MILL)).length], [4, 0]);
    for (const row of kept) await s.run(s.door.products.remove(productName(row)));
    assert.equal((await s.listed({ owner: 'removed' })).length, 0);
    assert.deepEqual([s.onDisk('r-1'), s.onDisk('r-3').length], [[], 3]);
  });

  test('its files removed where asked, those of a run deleted before it too', async () => {
    const s = await milled();
    await s.run(forgetRun('r-1', { products: 'keep' }));
    await s.run(asked({ products: 'delete' }));
    await s.passes();
    const over = await s.run(factoryDeletion(MILL));
    assert.deepEqual([over.state, over.kept, over.keptIn], ['removed', { files: 0, bytes: 0 }, undefined]);
    assert.deepEqual([s.onDisk('r-1'), s.onDisk('r-2')], [[], []]);
    assert.equal((await s.listed({ owner: 'removed' })).length, 0);
  });

  test('a new factory of the name lists none of the files, and its delete answers for itself', async () => {
    const s = await milled();
    await s.run(asked());
    await s.passes();
    await s.factory();
    assert.equal((await s.listed({}, MILL)).length, 0);
    assert.equal((await s.refused(factoryDeletion(MILL)))?._tag, 'NotFound');
    await s.run(asked({ products: 'delete' }));
    await s.passes();
    assert.equal((await s.listed({ owner: 'removed', factory: MILL })).length, 4);
  });

  test('more runs than a pass removes are removed by the passes after it', async () => {
    const s = await aDeletionStore();
    await s.factory();
    for (let n = 0; n <= REMOVED_A_PASS; n++) await s.made(`m-${n}`, { factory: MILL });
    await s.run(asked());
    await s.passes();
    assert.deepEqual((await s.run(factoryDeletion(MILL))).runs, { removed: REMOVED_A_PASS, left: 1 });
    await s.passes();
    assert.equal((await s.run(factoryDeletion(MILL))).state, 'removed');
  });
});

describe('a factory with no run', () => {
  test('is gone in the answer, with its folder, and no pass is waited for', async () => {
    const s = await aDeletionStore();
    await s.factory();
    const folder = path.join(s.home, 'factories', MILL);
    fs.mkdirSync(folder, { recursive: true });
    const answered = await s.run(asked());
    assert.deepEqual([answered.state, answered.runs, answered.waiting], ['removed', { removed: 0, left: 0 }, []]);
    assert.deepEqual([await factoryThere(s), fs.existsSync(folder)], [false, false]);
  });

  test('cut before any write of its delete, is finished by the next pass', async () => {
    let cuts = 0;
    for (let n = 1, cut = true; cut; n++) {
      const s = await aDeletionStore();
      await s.factory();
      cut = await s.cutAfter(n, asked());
      await s.passes();
      assert.deepEqual([(await s.run(factoryDeletion(MILL))).state, await factoryThere(s)], ['removed', false], `cut after its write ${n}`);
      if (cut) cuts++;
    }
    assert.ok(cuts > 1, `${cuts} cuts`);
  });
});

describe('a factory with a run that is not finished', () => {
  test('REFUSED: the run is named, the option that cancels it offered, and nothing is written', async () => {
    const s = await milled();
    await s.made('r-4', { factory: MILL, open: true });
    const refused = await s.refused(asked());
    assert.deepEqual([refused?._tag, refused?.details?.users], ['Conflict', ['r-4']]);
    assert.match(JSON.stringify(refused?.details), /cancelRuns/);
    assert.equal((await s.refused(factoryDeletion(MILL)))?._tag, 'NotFound');
    await s.passes();
    assert.deepEqual([await factoryThere(s), await s.there('r-1')], [true, true]);
  });

  test('with the option it is cancelled, waited for, and then removed with the factory', async () => {
    const s = await milled();
    await s.made('r-4', { factory: MILL, open: true });
    await s.run(asked({ cancelRuns: true, by: { kind: 'user', user: 'sam' } }));
    await s.passes();
    const waits = await s.run(factoryDeletion(MILL));
    assert.deepEqual([waits.state, waits.runs, waits.waiting.map((one) => one.run)], ['removing', { removed: 2, left: 1 }, ['r-4']]);
    const [row] = await s.run(s.ks.rows.all<{ cancelled: string | null }>("SELECT cancelled FROM runs WHERE name = 'r-4'"));
    assert.ok(row?.cancelled, waits.waiting[0]?.why);
    assert.equal(await factoryThere(s), true);
    await s.over('r-4');
    await s.passes();
    assert.equal((await s.run(factoryDeletion(MILL))).state, 'removed');
    assert.equal(await factoryThere(s), false);
  });

  test('a run that starts again meanwhile holds the delete until it is asked to cancel', async () => {
    const s = await milled();
    await s.run(asked());
    await s.run(s.ks.within((tx) => tx.rows.run("UPDATE runs SET state = 'working', open = 1 WHERE name = 'r-1'", [])));
    await s.passes();
    assert.deepEqual(
      (await s.run(factoryDeletion(MILL))).waiting.map((one) => one.run),
      ['r-1'],
    );
    assert.equal((await s.run(asked({ cancelRuns: true }))).cancelRuns, true);
    assert.equal((await s.run(asked())).cancelRuns, true);
  });
});

describe('while a factory is being deleted', () => {
  test('REFUSED: a new run in it, and a new factory of its name', async () => {
    const s = await milled();
    await s.run(asked());
    const started = await s.refused(s.door.runs.create({ ...runOf({}, 'r-9'), factory: MILL }));
    assert.deepEqual([started?._tag, started?.details?.causes], ['Conflict', [{ reason: 'Removing' }]]);
    const made = await s.refused(
      Effect.flatMap(Effect.succeed(s.factories), (door) =>
        door.factories.create({ name: MILL, volumes: [], workflows: [], hires: {}, schedules: {} }),
      ),
    );
    assert.equal(made?._tag, 'Conflict');
  });

  test('REFUSED for a run not finished: the way out is the same delete, with what becomes of the files as it was asked', async () => {
    const s = await aDeletionStore();
    await s.factory();
    await s.made('r-9', { factory: MILL, open: true });
    const way = async (products: 'keep' | 'delete') => JSON.stringify((await s.refused(asked({ products })))?.details);
    assert.match(await way('delete'), /delete factories\/mill --products delete --cancel-runs/);
    assert.doesNotMatch(await way('keep'), /--products/);
  });

  test('REFUSED: a run filed once its delete is over, as by a start that read the factory before', async () => {
    const s = await aDeletionStore();
    await s.factory();
    assert.equal((await s.run(asked())).state, 'removed');
    const started = await s.refused(s.door.runs.create({ ...runOf({}, 'r-9'), factory: MILL }));
    assert.deepEqual(started?.details?.causes, [{ reason: 'Removing' }]);
  });

  test('a file kept before that cannot be removed is said on the deletion, until it can', async () => {
    const s = await milled();
    await s.run(forgetRun('r-1', { products: 'keep' }));
    const at = path.join(s.home, 'runs', 'r-1', 'artifacts', 'make');
    fs.chmodSync(at, 0o500);
    try {
      await s.run(asked({ products: 'delete' }));
      await s.passes();
      const waits = await s.run(factoryDeletion(MILL));
      assert.deepEqual([waits.state, waits.waiting, typeof waits.message], ['removing', [], 'string']);
    } finally {
      fs.chmodSync(at, 0o755);
    }
    await s.passes();
    const over = await s.run(factoryDeletion(MILL));
    assert.deepEqual([over.state, over.message], ['removed', undefined]);
  });

  test('a deleted run whose files cannot be removed holds back no other', async () => {
    const s = await aDeletionStore();
    const [stuck, next] = ['b-1', 'b-2'].map((id) => path.join(s.home, 'runs', id, 'inputs'));
    for (const at of [stuck, next]) {
      fs.mkdirSync(at, { recursive: true });
      fs.writeFileSync(path.join(at, 'card.md'), 'the card');
    }
    for (const id of ['b-1', 'b-2']) await s.run(s.door.forgetting.write(RunId.read(id), []));
    fs.chmodSync(stuck, 0o500);
    try {
      await s.passes();
      assert.deepEqual([fs.existsSync(stuck), fs.existsSync(next)], [true, false]);
    } finally {
      fs.chmodSync(stuck, 0o755);
    }
    await s.passes();
    assert.equal(fs.existsSync(stuck), false);
  });

  test('a run whose session is still ending stays, so the transcript it leaves is counted once it has', async () => {
    const board = testEngine();
    const s = await aDeletionStore(() => EngineService.layer({ ...engineOf(board.layer), close: () => Effect.void }));
    await s.factory();
    await s.made('r-1', { factory: MILL });
    const task = stepTaskId({ id: 'r-1' }, 'make');
    await s.run(Effect.flatMap(EngineService, (e) => e.file({ id: task, brief: 'make it', cwd: s.home })));
    board.keeps(task, { sessions: [{ name: 's-1', sessionId: 's-1', place: 'UsersOwn', bytes: 5 }] });
    board.settle(task, 'input-required', { closeout: { outcome: 'blocked', summary: 'a word', artifacts: [], needs: 'which' } });
    await s.run(asked());
    await s.passes();
    const ending = await s.run(factoryDeletion(MILL));
    assert.deepEqual([ending.state, ending.waiting.map(({ run }) => run), ending.transcripts.left], ['removing', ['r-1'], 0]);
    board.settle(task, 'succeeded');
    await s.passes();
    const over = await s.run(factoryDeletion(MILL));
    assert.deepEqual([over.state, over.transcripts], ['removed', { left: 1, folders: ['/UsersOwn'] }]);
  });

  test('a run whose files do not read stays, with why, and so does the factory, until they do', async () => {
    const s = await milled();
    const at = path.join(s.home, 'runs', 'r-1', 'artifacts', 'make', 'pictures');
    fs.chmodSync(at, 0o000);
    try {
      await s.run(asked());
      await s.passes();
      const waits = await s.run(factoryDeletion(MILL));
      assert.deepEqual([waits.state, waits.runs.left, waits.waiting.map((one) => one.run)], ['removing', 1, ['r-1']]);
      assert.equal(await factoryThere(s), true);
    } finally {
      fs.chmodSync(at, 0o755);
    }
    await s.passes();
    assert.equal((await s.run(factoryDeletion(MILL))).state, 'removed');
  });
});

test('REFUSED: the default factory, a name no factory has, and one that is no name', async () => {
  const s = await aDeletionStore();
  assert.equal((await s.refused(factoryDeleted('default', { cancelRuns: true })))?._tag, 'Conflict');
  assert.equal((await s.refused(factoryDeleted('nobody', { cancelRuns: true })))?._tag, 'NotFound');
  assert.equal((await s.refused(factoryDeleted('No Slug', { cancelRuns: true })))?._tag, 'Invalid');
  assert.equal(
    (await s.refused(s.factories.deletions.ask(FactoryName.read('nobody'), { products: 'keep', cancelRuns: false })))?._tag,
    'NotFound',
  );
});
