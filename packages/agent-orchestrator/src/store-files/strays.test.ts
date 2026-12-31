/**
 * The store's files and their rows made to agree by the disk sweep (`diskOnce`, `straysSettled`), on a store of scratch, the runtime's
 * stand-in and a clock the test moves: what is found, said on the feed, kept, and removed, and by whose word. What is done with one is
 * `strayFate`'s, proved by its contract; the kills are `test/products-kills.test.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from '../../test/placed.ts';
import { aStore, ID, runOf, stepAt, type Store } from '../../test/products-stage.ts';
import { DAY, FIRST, placedOn, plantedAt, strayLinesOf, straysFound, sweptOn } from '../../test/strays-stage.ts';
import { storeRoots } from '../disk/disk.store.ts';
import { freshDiskMemory } from '../disk/disk.verb.ts';
import { walk } from '../forget/prune/freed.store.ts';
import { RunId } from '../record/record.model.ts';
import { EngineService } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import { strayLooked, uploadFile, workRemoved } from './paths.store.ts';
import { bytesKept, Uploads } from './uploads.store.ts';
import { straysPruned } from './strays.verb.ts';

const run = Effect.runPromise;
const engine = eachTest(testEngine);

const sweepOn = (s: Store, day: number, memory = freshDiskMemory()) => sweptOn(s, engine(), day, memory);

/** A person's `nemia prune --strays` on `day`: what is listed, or `paths` removed. */
const prunedBy = (s: Store, day: number, paths?: readonly string[]) =>
  placedOn(s, engine(), day, straysPruned({ kind: 'user', name: 'owner' }, paths));

/** Two sweeps of one daemon on `day`: a run's folder no row names is judged by the second. */
const sweptTwice = async (s: Store, day: number) => {
  const memory = freshDiskMemory();
  for (const at of [day, day + 1 / 24]) await sweepOn(s, at, memory);
  return memory;
};

const reasonsOf = async (s: Store) => (await strayLinesOf(s)).map(({ reason }) => reason);

/** A store with one run that is over, the one file its step left listed. */
const settled = async () => {
  const s = await aStore();
  await run(s.door.runs.create(runOf({ make: { taskId: null } })));
  await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true) })));
  s.left('make', { 'a.md': 'left' });
  await s.over();
  await s.pass();
  return s;
};

/** Another run, over and listed. */
const another = async (s: Store, id: string) => {
  await run(s.door.runs.create(runOf({ make: stepAt('make', true, { id }) }, id)));
  s.left('make', { 'a.md': 'left' }, id);
  await s.over(id);
  await s.pass();
};

const strayOfStep = `runs/${ID}/artifacts/make/b.md`;

describe('bytes no row names go 7 days after the feed said them', () => {
  test('a file beside a step’s own is there on day 6 and gone on day 8, said once found, with the date and how to keep it, and once removed', async () => {
    const s = await settled();
    const at = plantedAt(s, strayOfStep);
    for (const day of [0, 1, 6]) await sweepOn(s, day);
    assert.ok(fs.existsSync(at));
    const [found, ...more] = await strayLinesOf(s);
    assert.deepEqual([found?.reason, found?.waits, more], ['StrayFilesFound', undefined, []]);
    for (const said of [strayOfStep, '2027-01-08 00:00', 'move it out']) assert.ok(found?.note.includes(said), said);
    await sweepOn(s, 8);
    assert.equal(fs.existsSync(at), false);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept' } });
    const lines = await strayLinesOf(s);
    assert.deepEqual(
      lines.map((line) => line.reason),
      ['StrayFilesFound', 'StrayFilesRemoved'],
    );
    for (const said of [strayOfStep, '5 B']) assert.ok(lines[1]?.note.includes(said), said);
    assert.deepEqual(await straysFound(s), []);
  });

  test('its own time a year back and a daemon started again change nothing: the first finding counts', async () => {
    const s = await settled();
    const at = plantedAt(s, strayOfStep);
    const old = new Date(FIRST - 365 * DAY);
    fs.utimesSync(at, old, old);
    await sweepOn(s, 0);
    await sweepOn(s, 3);
    await sweepOn(s, 6.9);
    assert.ok(fs.existsSync(at));
    await sweepOn(s, 7);
    assert.equal(fs.existsSync(at), false);
  });

  test('a row written on day 3 keeps the bytes', async () => {
    const s = await settled();
    const file = plantedAt(s, strayOfStep);
    const tree = plantedAt(s, 'worktrees/r-2/make/a.md');
    await sweepOn(s, 0);
    assert.deepEqual(await straysFound(s), ['run-worktrees r-2', `step-file ${ID}/make/b.md`]);
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true, { n: 2 }) })));
    await s.over();
    await another(s, 'r-2');
    await sweepOn(s, 3);
    assert.deepEqual(await straysFound(s), []);
    await sweepOn(s, 8);
    assert.deepEqual(
      [file, tree].map((at) => fs.existsSync(at)),
      [true, true],
    );
    assert.deepEqual(await reasonsOf(s), ['StrayFilesFound']);
  });

  test('the closeout of a check and the worktrees of no run go; a git checkout among them is found once and stays, on a person’s word too', async () => {
    const s = await settled();
    const closeout = plantedAt(s, 'checks/ae_gone.closeout.json');
    const tree = plantedAt(s, 'worktrees/gone/make/a.md');
    const checkout = plantedAt(s, 'worktrees/cloned/run/a.md');
    plantedAt(s, 'worktrees/cloned/run/.git');
    const deep = plantedAt(s, 'worktrees/deep/make/repo/.git/HEAD');
    const within = plantedAt(s, `runs/${ID}/artifacts/make/repo/draft.md`);
    fs.mkdirSync(path.join(path.dirname(within), '.git'));
    for (const day of [0, 1, 8, 9]) await sweepOn(s, day);
    assert.deepEqual(
      [closeout, tree, checkout, deep, within].map((at) => fs.existsSync(at)),
      [false, false, true, true, true],
    );
    assert.equal(fs.existsSync(path.join(s.home, 'worktrees', 'gone')), false);
    assert.deepEqual(await straysFound(s), ['run-worktrees cloned', 'run-worktrees deep', `step-file ${ID}/make/repo/draft.md`]);
    assert.deepEqual((await reasonsOf(s)).sort(), ['StrayFilesFound', 'StrayFilesFound', 'StrayFilesRemoved']);
    const found = ['worktrees/cloned', 'worktrees/deep', `runs/${ID}/artifacts/make/repo/draft.md`];
    const { strays } = await prunedBy(s, 9, found);
    assert.deepEqual(
      strays.map(({ path: at, repository, removed }) => [at, repository, removed]),
      found.map((at) => [at, true, false]),
    );
    assert.ok([checkout, deep, within].every((at) => fs.existsSync(at)));
  });

  test('a second sweep writes nothing', async () => {
    const s = await settled();
    plantedAt(s, strayOfStep);
    plantedAt(s, 'worktrees/gone/a.md');
    await sweepOn(s, 0);
    const [head, feed] = [await run(s.ks.head), await strayLinesOf(s)];
    await sweepOn(s, 1);
    assert.equal(await run(s.ks.head), head);
    assert.deepEqual(await strayLinesOf(s), feed);
  });
});

describe('what the rows are too old to name waits on a person', () => {
  test('a database put back from an older copy beside newer runs: nothing goes by the clock, and the feed waits on a person until they say', async () => {
    const s = await settled();
    const newer = ['r-7', 'r-8'].map((id) => plantedAt(s, `runs/${id}/artifacts/make/a.md`));
    const closeout = plantedAt(s, 'checks/ae_newer.closeout.json');
    const memory = freshDiskMemory();
    await sweepOn(s, 0, memory);
    assert.deepEqual(await straysFound(s), []);
    for (const day of [0.1, 8, 30]) await sweepOn(s, day, memory);
    assert.ok([...newer, closeout].every((at) => fs.existsSync(at)));
    const lines = await strayLinesOf(s);
    assert.deepEqual(
      lines.map(({ reason, waits }) => [reason, waits]),
      [['StrayFilesFound', 'person']],
    );
    assert.ok(lines[0]?.note.includes('nemia prune --strays'));

    const listed = await prunedBy(s, 30);
    assert.deepEqual(
      listed.strays.map(({ path: at, removed }) => [at, removed]),
      [
        ['checks/ae_newer.closeout.json', false],
        ['runs/r-7', false],
        ['runs/r-8', false],
      ],
    );
    assert.ok([...newer, closeout].every((at) => fs.existsSync(at)));
    const pruned = await prunedBy(
      s,
      30,
      listed.strays.map((one) => one.path),
    );
    assert.deepEqual(
      pruned.strays.map((one) => one.removed),
      [true, true, true],
    );
    assert.ok([...newer, closeout].every((at) => !fs.existsSync(at)));
    assert.deepEqual(await reasonsOf(s), ['StrayFilesFound', 'StrayFilesRemoved']);
    assert.deepEqual(await straysFound(s), []);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept' } });
  });

  test('the newer database put back ends the finding, and the runs stay', async () => {
    const s = await settled();
    const at = plantedAt(s, 'runs/r-7/artifacts/make/a.md');
    await sweptTwice(s, 0);
    assert.deepEqual(await straysFound(s), ['run-folder r-7']);
    await another(s, 'r-7');
    await sweepOn(s, 1);
    assert.deepEqual(await straysFound(s), []);
    await sweepOn(s, 9);
    assert.ok(fs.existsSync(at));
  });

  test('strays of more than a small share of the store wait too, and are said again with a date once they are few', async () => {
    const s = await settled();
    const small = plantedAt(s, 'checks/ae_small.closeout.json');
    const large = plantedAt(s, 'checks/ae_large.closeout.json', 2 * 1024 * 1024);
    await sweepOn(s, 0);
    await sweepOn(s, 8);
    assert.deepEqual(
      [small, large].map((at) => fs.existsSync(at)),
      [true, true],
    );
    fs.rmSync(large);
    await sweepOn(s, 9);
    assert.deepEqual(
      (await strayLinesOf(s)).map(({ reason, waits }) => [reason, waits]),
      [
        ['StrayFilesFound', 'person'],
        ['StrayFilesFound', undefined],
      ],
    );
    await sweepOn(s, 15);
    assert.ok(fs.existsSync(small));
    await sweepOn(s, 16);
    assert.equal(fs.existsSync(small), false);
  });

  test('an agent’s session is refused the removal, and may list', async () => {
    const s = await settled();
    const at = plantedAt(s, 'runs/r-7/a.md');
    await sweptTwice(s, 0);
    const agent = { kind: 'session', task: 'ae_x' } as never;
    const refused = await placedOn(s, engine(), 0, Effect.flip(straysPruned(agent, ['runs/r-7'])));
    assert.equal(refused._tag, 'Forbidden');
    assert.ok(fs.existsSync(at));
    assert.equal((await placedOn(s, engine(), 0, straysPruned(agent, undefined))).strays.length, 1);
  });
});

describe('what a person lets go is what they were shown', () => {
  test('a run’s folder with a repository its step made stays, and still holds back the clock from the rest', async () => {
    const s = await settled();
    const draft = plantedAt(s, 'runs/r-7/work/make/repo/draft.md');
    fs.mkdirSync(path.join(path.dirname(draft), '.git'));
    const closeout = plantedAt(s, 'checks/ae_newer.closeout.json');
    await sweptTwice(s, 0);
    await sweepOn(s, 8);
    assert.ok(fs.existsSync(closeout));
    const { strays } = await prunedBy(s, 8, ['runs/r-7', 'checks/ae_newer.closeout.json']);
    assert.deepEqual(
      strays.map(({ path: at, repository, removed }) => [at, repository, removed]),
      [
        ['checks/ae_newer.closeout.json', false, true],
        ['runs/r-7', true, false],
      ],
    );
    assert.deepEqual([fs.existsSync(draft), fs.existsSync(closeout)], [true, false]);
  });

  test('a repository made after the finding was let go is found just before the removal', async () => {
    const s = await settled();
    const draft = plantedAt(s, 'worktrees/gone/make/repo/draft.md');
    await sweepOn(s, 0);
    const look = { kind: 'run-worktrees', name: 'gone', size: 5, there: true, checkout: false, unread: false } as const;
    await run(s.door.products.straysJudged([look], 0, FIRST + 8 * DAY));
    fs.mkdirSync(path.join(path.dirname(draft), '.git'));
    assert.equal(await run(s.door.products.strayTaken(look)), false);
    assert.ok(fs.existsSync(draft));
  });

  test('one that came to wait after the listing stays, said by the next', async () => {
    const s = await settled();
    const [first, later] = ['r-7', 'r-9'].map((id) => path.dirname(plantedAt(s, `runs/${id}/a.md`))) as [string, string];
    fs.renameSync(later, `${s.home}-later`);
    await sweptTwice(s, 0);
    const listed = (await prunedBy(s, 0)).strays.map((one) => one.path);
    fs.renameSync(`${s.home}-later`, later);
    await sweptTwice(s, 1);
    await prunedBy(s, 1, listed);
    assert.deepEqual([fs.existsSync(first), fs.existsSync(later)], [false, true]);
    assert.deepEqual(
      (await prunedBy(s, 1)).strays.map((one) => one.path),
      ['runs/r-9'],
    );
  });

  test('each one the clock takes is listed with its date, past those the feed names, and no word takes it before', async () => {
    const s = await settled();
    const all = Array.from({ length: 18 }, (_, n) => plantedAt(s, `checks/ae_${String(n).padStart(2, '0')}.closeout.json`));
    await sweepOn(s, 0);
    assert.ok((await strayLinesOf(s))[0]?.note.includes('nemia prune --strays'));
    const { strays } = await prunedBy(s, 1);
    assert.deepEqual([strays.length, [...new Set(strays.map((one) => one.goesAt))]], [18, ['2027-01-08T00:00:00.000Z']]);
    const asked = await prunedBy(
      s,
      1,
      strays.map((one) => one.path),
    );
    assert.ok(asked.strays.every((one) => !one.removed) && all.every((at) => fs.existsSync(at)));
  });

  test('more strays than one transaction takes are each found, and each removed', async () => {
    const s = await settled();
    const all = Array.from({ length: 1001 }, (_, n) => plantedAt(s, `checks/ae_${n}.closeout.json`, 1));
    await sweepOn(s, 0);
    assert.equal((await straysFound(s)).length, 1001);
    await sweepOn(s, 8);
    assert.ok(all.every((at) => !fs.existsSync(at)));
    assert.deepEqual(await straysFound(s), []);
    const tally = (await reasonsOf(s)).reduce<Record<string, number>>((sum, one) => ({ ...sum, [one]: (sum[one] ?? 0) + 1 }), {});
    assert.deepEqual(tally, { StrayFilesFound: 3, StrayFilesRemoved: 3 });
  });
});

describe('a run that is starting', () => {
  test('its folder, there a moment before its row, is no finding, and what was found before keeps its date', async () => {
    const s = await settled();
    const closeout = plantedAt(s, 'checks/ae_gone.closeout.json');
    await sweepOn(s, 0);
    const memory = freshDiskMemory();
    const input = plantedAt(s, 'runs/r-2/inputs/brief.md');
    await sweepOn(s, 1, memory);
    assert.deepEqual(await straysFound(s), ['check-closeout ae_gone']);
    await run(s.door.runs.create(runOf({ make: stepAt('make', true, { id: 'r-2' }) }, 'r-2')));
    await sweepOn(s, 1.1, memory);
    assert.deepEqual([await straysFound(s), await reasonsOf(s)], [['check-closeout ae_gone'], ['StrayFilesFound']]);
    await sweepOn(s, 7, memory);
    assert.deepEqual([fs.existsSync(input), fs.existsSync(closeout)], [true, false]);
  });
});

describe('a row whose bytes are gone', () => {
  test('reads lost, and kept again once they are back; a folder gone whole makes each of its files lost', async () => {
    const s = await settled();
    await another(s, 'r-2');
    const at = path.join(s.folder('make'), 'a.md');
    fs.rmSync(at);
    await sweepOn(s, 0);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'lost' } });
    s.left('make', { 'a.md': 'left' });
    await sweepOn(s, 0);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept' } });
    fs.rmSync(path.join(s.home, 'runs', ID), { recursive: true });
    await sweepOn(s, 0);
    assert.deepEqual([await s.rows(), await s.rows('r-2')], [{ make: { 'a.md': 'lost' } }, { make: { 'a.md': 'kept' } }]);
  });

  test('says nothing where the folder of the files does not list', async (c) => {
    if (process.getuid?.() === 0) return c.skip('root reads what a mode forbids');
    const s = await settled();
    fs.chmodSync(s.folder('make'), 0o000);
    c.onTestFinished(() => fs.chmodSync(s.folder('make'), 0o755));
    await sweepOn(s, 0);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept' } });
  });

  test.each([
    [
      'empty',
      (at: string) => {
        fs.rmSync(at, { recursive: true });
        fs.mkdirSync(at);
      },
    ],
    ['gone', (at: string) => fs.rmSync(at, { recursive: true })],
    [
      'a file',
      (at: string) => {
        fs.rmSync(at, { recursive: true });
        fs.writeFileSync(at, '');
      },
    ],
  ])('a runs folder that is %s writes nothing lost and finds nothing', async (_said, broken) => {
    const s = await settled();
    const closeout = plantedAt(s, 'checks/ae_gone.closeout.json');
    broken(path.join(s.home, 'runs'));
    const head = await run(s.ks.head);
    const memory = freshDiskMemory();
    for (const day of [0, 8]) await sweepOn(s, day, memory);
    assert.ok(memory.strays.unlisted);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept' } });
    assert.deepEqual([await run(s.ks.head), await strayLinesOf(s), await straysFound(s)], [head, [], []]);
    assert.ok(fs.existsSync(closeout));
  });
});

describe('what is never judged', () => {
  test('a run in play, and one whose files were not listed', async () => {
    const s = await settled();
    for (const id of ['r-2', 'r-3']) {
      await run(s.door.runs.create(runOf({ make: stepAt('make', true, { id }) }, id)));
      s.left('make', { 'a.md': 'left' }, id);
    }
    await s.over('r-3');
    plantedAt(s, 'runs/r-2/artifacts/make/more.md');
    for (const day of [0, 8]) await sweepOn(s, day);
    assert.deepEqual([await straysFound(s), await strayLinesOf(s)], [[], []]);
    assert.ok(fs.existsSync(path.join(s.folder('make', 'r-2'), 'more.md')) && fs.existsSync(path.join(s.folder('make', 'r-3'), 'a.md')));
  });

  test('a factory’s tree, a volume linked in, frozen, clones, caches, files, the runtime’s, and what Nemia keeps beside a run’s files', async () => {
    const s = await settled();
    const volume = fs.mkdtempSync(path.join(path.dirname(s.home), 'volume-'));
    fs.writeFileSync(path.join(volume, 'theirs.md'), 'theirs');
    fs.symlinkSync(volume, path.join(s.home, 'runs', ID, 'artifacts', 'make', 'volume'));
    fs.symlinkSync(volume, path.join(s.home, 'runs', 'linked'));
    fs.mkdirSync(path.join(s.home, 'worktrees'));
    fs.symlinkSync(volume, path.join(s.home, 'worktrees', 'linked'));
    const files = [
      'factories/f/files/x.md',
      'factories/f/workflows/x/WORKFLOW.md',
      'frozen/abc/x.md',
      'clones/r/x.md',
      'caches/x/x.md',
      'files/x.md',
      'engine/runs/claude/ae_gone/journal.jsonl',
      'worktrees/.clearing/x/a.md',
      `runs/.${ID}.mark/x`,
      `runs/${ID}/x.md`,
      `runs/${ID}/artifacts/make/given/x.md`,
      `runs/${ID}/artifacts/make/checks/x.log`,
      'checks/ae_gone.log',
      'checks/deep/ae_gone.closeout.json',
    ].map((rel) => plantedAt(s, rel));
    for (const day of [0, 8]) await sweepOn(s, day);
    assert.deepEqual([await straysFound(s), await strayLinesOf(s)], [[], []]);
    for (const at of [...files, path.join(volume, 'theirs.md')]) assert.ok(fs.existsSync(at), at);
  });

  test('anything, where the store’s database cannot be opened', async () => {
    const s = await settled();
    const at = plantedAt(s, strayOfStep);
    const shut = { ...s, door: { ...s.door, products: { ...s.door.products, strays: () => Effect.succeed(undefined) } } } satisfies Store;
    for (const day of [0, 8]) await sweepOn(shut, day);
    assert.ok(fs.existsSync(at));
    assert.deepEqual(await straysFound(s), []);
  });
});

/** The id of an upload whose digits are all `digit`. */
const uploadId = (digit: number) => `file_${String(digit).repeat(32)}`;

/** Bytes among the uploads, `rel` from their folder, last written `day` days after the first. */
const sentAt = (s: Store, rel: string, day: number, size?: number) => {
  const at = plantedAt(s, `files/${rel}`, size);
  fs.utimesSync(at, new Date(FIRST + day * DAY), new Date(FIRST + day * DAY));
  return at;
};

/** An upload of `namespace` with its row, as a proposal's content is kept, its bytes last written long ago. */
const rowedUpload = async (s: Store, namespace: string) => {
  const file = await run(
    s.ks.within((tx) => bytesKept(tx, s.home, namespace, 'a.json', 'application/json', Buffer.from('[]'), '2026-01-01T00:00:00.000Z')),
  );
  const at = uploadFile(s.home, namespace, file.id);
  fs.utimesSync(at, new Date(FIRST - 90 * DAY), new Date(FIRST - 90 * DAY));
  return at;
};

describe('the bytes of uploads no row names', () => {
  test('bytes and a part a send left are there on day 6 and gone on day 8, said by where they are', async () => {
    const s = await settled();
    const names = [`acme/${uploadId(1)}`, `default/${uploadId(2)}.part`];
    const leftOver = names.map((name) => sentAt(s, name, -2));
    for (const day of [0, 6]) await sweepOn(s, day);
    assert.deepEqual(
      leftOver.map((at) => fs.existsSync(at)),
      [true, true],
    );
    const [found, ...more] = await strayLinesOf(s);
    assert.deepEqual([found?.reason, found?.waits, more], ['StrayFilesFound', undefined, []]);
    for (const name of names) assert.ok(found?.note.includes(`files/${name}`), name);
    await sweepOn(s, 8);
    assert.deepEqual(
      leftOver.map((at) => fs.existsSync(at)),
      [false, false],
    );
    assert.deepEqual([await straysFound(s), await reasonsOf(s)], [[], ['StrayFilesFound', 'StrayFilesRemoved']]);
  });

  test('when bytes were last written is a whole time, as what judges them asks', async () => {
    const s = await settled();
    const name = `acme/${uploadId(1)}`;
    fs.utimesSync(sentAt(s, name, 0), 1_767_225_600.1234, 1_767_225_600.1234);
    const looked = await strayLooked(s.home, 'upload', name);
    assert.equal('writtenMs' in looked && looked.writtenMs, 1_767_225_600_123);
  });

  test('bytes written an hour ago are not judged, nor is an upload days in the sending, which is then kept', async () => {
    const s = await settled();
    sentAt(s, `acme/${uploadId(1)}`, -1 / 24);
    await sweepOn(s, 0);
    const { uploads } = await run(Uploads);
    const rooted = <A, E>(ask: Effect.Effect<A, E>) => run(Effect.provideService(ask, StoreRoot, s.home));
    const begun = await rooted(uploads.begin('acme', FIRST));
    assert.ok(begun);
    const part = `${uploadFile(s.home, 'acme', begun.id)}.part`;
    for (const day of [2, 4, 6, 8, 10, 12]) {
      begun.write(Buffer.from('more'));
      fs.utimesSync(part, new Date(FIRST + day * DAY), new Date(FIRST + day * DAY));
      await sweepOn(s, day + 0.9);
      assert.ok(!(await straysFound(s)).some((one) => one.includes(begun.id)), `day ${day}`);
    }
    begun.close();
    const file = {
      id: begun.id,
      name: 'a.txt',
      mediaType: 'text/plain',
      size: 24,
      digest: begun.digest(),
      createdAt: new Date(FIRST).toISOString(),
    };
    await rooted(uploads.keep('acme', file));
    for (const day of [20, 40]) await sweepOn(s, day);
    assert.ok(fs.existsSync(uploadFile(s.home, 'acme', begun.id)));
    assert.ok(!(await strayLinesOf(s)).some(({ note }) => note.includes(begun.id)));
  });

  test('one with a row that nothing names, and one of a factory that is gone, are never found', async () => {
    const s = await settled();
    const kept = [await rowedUpload(s, 'default'), await rowedUpload(s, 'deleted-factory')];
    for (const day of [0, 8, 30]) await sweepOn(s, day);
    assert.ok(kept.every((at) => fs.existsSync(at)));
    assert.deepEqual([await straysFound(s), await strayLinesOf(s)], [[], []]);
  });

  test('a row made after the bytes were found keeps them', async () => {
    const s = await settled();
    const at = await rowedUpload(s, 'acme');
    const name = `acme/${path.basename(at)}`;
    const rows = await run(s.ks.rows.all<Record<string, string | number>>('SELECT * FROM files', []));
    await run(s.ks.within((tx) => tx.rows.run('DELETE FROM files', [])));
    await sweepOn(s, 0);
    assert.deepEqual(await straysFound(s), [`upload ${name}`]);
    const [row = {}] = rows;
    const columns = Object.keys(row);
    await run(
      s.ks.within((tx) =>
        tx.rows.run(`INSERT INTO files (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, Object.values(row)),
      ),
    );
    await sweepOn(s, 8);
    assert.deepEqual([fs.existsSync(at), await straysFound(s)], [true, []]);
  });

  test('a large part a send left goes by the clock; as many bytes under a whole id wait on a person', async () => {
    const large = 2 * 1024 * 1024;
    const [parts, whole] = [await settled(), await settled()];
    const part = sentAt(parts, `acme/${uploadId(1)}.part`, -2, large);
    const bytes = sentAt(whole, `acme/${uploadId(1)}`, -2, large);
    for (const day of [0, 8]) for (const s of [parts, whole]) await sweepOn(s, day);
    assert.deepEqual([fs.existsSync(part), fs.existsSync(bytes)], [false, true]);
    assert.deepEqual(
      (await strayLinesOf(whole)).map(({ waits }) => waits),
      ['person'],
    );
    await prunedBy(whole, 9, [`files/acme/${uploadId(1)}`]);
    assert.equal(fs.existsSync(bytes), false);
  });

  test('one whose record is of before the database is given its row by the sweep, and is no finding', async () => {
    const s = await settled();
    const at = sentAt(s, `acme/${uploadId(1)}`, -90);
    const record = {
      id: uploadId(1),
      name: 'a.txt',
      mediaType: 'text/plain',
      size: 5,
      createdAt: new Date(FIRST - 90 * DAY).toISOString(),
    };
    const former = `${at}.json`;
    fs.writeFileSync(former, JSON.stringify(record));
    for (const day of [0, 8]) await sweepOn(s, day);
    assert.deepEqual([fs.existsSync(at), fs.existsSync(former)], [true, false]);
    assert.deepEqual([await straysFound(s), await strayLinesOf(s)], [[], []]);
  });

  test('a link in the place of bytes, or of a namespace, is never followed nor removed', async () => {
    const s = await settled();
    const theirs = fs.mkdtempSync(path.join(path.dirname(s.home), 'theirs-'));
    const old = path.join(theirs, uploadId(1));
    fs.writeFileSync(old, 'theirs');
    fs.utimesSync(old, new Date(FIRST - 9 * DAY), new Date(FIRST - 9 * DAY));
    fs.mkdirSync(path.join(s.home, 'files', 'acme'), { recursive: true });
    fs.symlinkSync(old, path.join(s.home, 'files', 'acme', uploadId(1)));
    fs.symlinkSync(theirs, path.join(s.home, 'files', 'linked'));
    for (const day of [0, 8]) await sweepOn(s, day);
    assert.deepEqual([await straysFound(s), fs.readFileSync(old, 'utf8')], [[], 'theirs']);
    assert.ok(fs.lstatSync(path.join(s.home, 'files', 'acme', uploadId(1))).isSymbolicLink());
  });

  test('are met by the walk that reads each name once, and are sized as other than any part', async () => {
    const s = await settled();
    sentAt(s, `acme/${uploadId(1)}`, -2);
    sentAt(s, `acme/${uploadId(2)}.part`, -2);
    const roots = storeRoots(s.home);
    const { names, bytes } = await run(walk(roots.flatMap((root) => (root.own === undefined ? [root.path] : []))));
    const walked = roots.filter((root) => root.own === undefined);
    const others = roots.reduce((sum, root) => sum + (root.part === 'other' ? (root.own ?? bytes[walked.indexOf(root)] ?? 0) : 0), 0);
    const swept = await sweepOn(s, 0);
    assert.equal(swept.names, names);
    assert.deepEqual(
      swept.reading.entries.filter(({ part }) => part === 'other'),
      [{ part: 'other', kind: 'other', bytes: others, unread: 0 }],
    );
  });
});

test('the sweep reads each name once, strays or none, and sizes the store the same', async () => {
  const s = await settled();
  const bare = async () => (await run(walk(storeRoots(s.home).flatMap((root) => (root.own === undefined ? [root.path] : []))))).names;
  assert.equal((await sweepOn(s, 0)).names, await bare());
  plantedAt(s, strayOfStep);
  plantedAt(s, 'worktrees/gone/a.md');
  plantedAt(s, 'checks/ae_gone.closeout.json');
  const before = await bare();
  const [found, again] = [await sweepOn(s, 0), await sweepOn(s, 1)];
  assert.deepEqual([found.names, again.names], [before, before]);
  assert.deepEqual(found.reading.entries, again.reading.entries);
});

/** A record planted in the runtime's stand-in. */
type Planted = ReturnType<typeof testEngine>['strays'][number];

/** The harness folder of the factory `name`, made. */
const folderOf = (s: Store, name: string) => {
  const at = path.join(s.home, 'factories', name, 'harness', 'claude');
  fs.mkdirSync(at, { recursive: true });
  return at;
};
const left = (folder: string, sessionId: string, more: Partial<Planted> = {}) =>
  engine().strays.push({ harness: 'claude', folder, sessionId, bytes: 7, writtenAt: new Date(FIRST - 90 * DAY).toISOString(), ...more });

/** What is planted of the transcripts changed, as the runtime then tells it. */
const nowLeft = (more: Partial<Planted>) => engine().strays.splice(0, Infinity, ...engine().strays.map((one) => ({ ...one, ...more })));

/** A store whose one transcript was found, its removal begun where `begun`. */
const transcriptFound = async (begun: boolean) => {
  engine().strays.length = 0;
  const s = await settled();
  left(folderOf(s, 'f'), 'one');
  await sweepOn(s, 0);
  if (begun) await run(s.ks.within((tx) => tx.rows.run('UPDATE strays SET removing = 1', [])));
  return s;
};

describe('transcripts no task names', () => {
  test('those of a factory’s folder, a deleted one’s too, are found and go by the runtime 7 days later; a person’s own folder is never asked', async () => {
    const s = await settled();
    left(folderOf(s, 'deleted'), 'one');
    left(path.join(os.homedir(), '.claude'), 'theirs');
    for (const day of [0, 6]) await sweepOn(s, day);
    assert.deepEqual(await straysFound(s), ['transcript claude/deleted/one']);
    assert.equal(engine().strays.length, 2);
    await sweepOn(s, 8);
    assert.deepEqual(
      engine().strays.map((one) => one.sessionId),
      ['theirs'],
    );
    assert.deepEqual(await reasonsOf(s), ['StrayFilesFound', 'StrayFilesRemoved']);
    assert.deepEqual(await straysFound(s), []);
  });

  test('the runtime is asked once an hour by one daemon, and a session named since is let be', async () => {
    const s = await settled();
    const folder = folderOf(s, 'f');
    const memory = freshDiskMemory();
    await sweepOn(s, 0, memory);
    left(folder, 'one');
    await sweepOn(s, 0.5 / 24, memory);
    assert.deepEqual(await straysFound(s), []);
    await sweepOn(s, 1 / 24, memory);
    assert.deepEqual(await straysFound(s), ['transcript claude/f/one']);
    engine().strays.length = 0;
    await sweepOn(s, 3 / 24, memory);
    assert.deepEqual(await straysFound(s), []);
    assert.deepEqual(await reasonsOf(s), ['StrayFilesFound']);
  });

  test('one the runtime is unsure of is neither found nor removed', async () => {
    const s = await settled();
    left(folderOf(s, 'f'), 'one', { left: { reason: 'Unsure' } });
    for (const day of [0, 8, 16]) await sweepOn(s, day);
    assert.deepEqual([engine().strays.length, await straysFound(s), await strayLinesOf(s)], [1, [], []]);
  });

  test.each([false, true])(
    'one the runtime tells no more is not said gone while its folder is not read, its removal begun: %s',
    async (begun) => {
      const s = await transcriptFound(begun);
      nowLeft({ unlisted: true });
      await sweepOn(s, 1);
      assert.deepEqual([await straysFound(s), await reasonsOf(s)], [['transcript claude/f/one'], ['StrayFilesFound']]);
      nowLeft({ unlisted: false });
      await sweepOn(s, 7);
      assert.deepEqual([engine().strays, await reasonsOf(s)], [[], ['StrayFilesFound', 'StrayFilesRemoved']]);
    },
  );

  test('the factories’ folder that does not read leaves every finding as it is', async (c) => {
    if (process.getuid?.() === 0) return c.skip('root reads what a mode forbids');
    const s = await transcriptFound(true);
    const factories = path.join(s.home, 'factories');
    fs.chmodSync(factories, 0o000);
    c.onTestFinished(() => fs.chmodSync(factories, 0o755));
    await sweepOn(s, 1);
    assert.deepEqual([await straysFound(s), await reasonsOf(s)], [['transcript claude/f/one'], ['StrayFilesFound']]);
  });

  test('one a task names again is let be, and never said removed', async () => {
    const s = await transcriptFound(true);
    nowLeft({ left: { reason: 'Named', tasks: ['ae_again'] } });
    await sweepOn(s, 8);
    assert.deepEqual([engine().strays.length, await straysFound(s), await reasonsOf(s)], [1, [], ['StrayFilesFound']]);
  });

  test('one gone by another hand after its removal began is said removed', async () => {
    const s = await transcriptFound(true);
    engine().strays.length = 0;
    await sweepOn(s, 1);
    assert.deepEqual([await straysFound(s), await reasonsOf(s)], [[], ['StrayFilesFound', 'StrayFilesRemoved']]);
  });
});

/** The task of the run's step, over in the runtime, naming the session `s-1` or none, and that session's bytes in a factory's folder. */
const transcriptKept = async (s: Store) => {
  const task = stepAt('make', true).taskId;
  engine().strays.length = 0;
  left(folderOf(s, 'f'), 's-1');
  await placedOn(
    s,
    engine(),
    0,
    Effect.flatMap(EngineService, (e) => e.file({ id: task, brief: 'x', cwd: s.home, harness: 'claude' })),
  );
  engine().settle(task, 'succeeded');
  const names = (there: boolean) =>
    engine().keeps(task, there ? { sessions: [{ name: task, sessionId: 's-1', place: 'Handed', bytes: 7 }] } : {});
  names(true);
  return { task, names };
};
const transcriptRow = async (s: Store) =>
  (await run(s.ks.rows.all<{ state: string }>("SELECT state FROM run_folders WHERE kind = 'transcript'"))).map(({ state }) => state);

/** The transcripts of the run marked let go on `day`, `early` where another hand removed them. */
const letGoOn = async (s: Store, day: number, task: string, early: boolean) => {
  const id = RunId.read(ID);
  const mark = { at: new Date(FIRST + day * DAY).toISOString(), tasks: [task], bytes: 7, ...(early ? { early: true as const } : {}) };
  assert.ok(await run(s.door.runs.letGo(id, mark, (await run(s.door.runs.stamp(id))) ?? '')));
};

/** Nothing of the run lost, found or said, its transcript's bytes as many as `bytes`. */
const leftAlone = async (s: Store, bytes: number) =>
  assert.deepEqual(
    [await s.rows(), await straysFound(s), await strayLinesOf(s), engine().strays.length],
    [{ make: { 'a.md': 'kept' } }, [], [], bytes],
  );

describe('what the clock of a finished run’s folders takes', () => {
  test('a transcript announced to go and one let go, whatever is left of it, is the clock’s: neither found nor removed', async () => {
    const s = await settled();
    const { task, names } = await transcriptKept(s);
    await run(s.ks.within((tx) => tx.rows.run('UPDATE runs SET folders_not_before = ?', [FIRST + 30 * DAY])));
    for (const day of [0, 8]) await sweepOn(s, day);
    assert.deepEqual(await transcriptRow(s), ['there']);
    await leftAlone(s, 1);
    await letGoOn(s, 30, task, false);
    for (const day of [30, 38]) await sweepOn(s, day);
    await leftAlone(s, 1);
    names(false);
    for (const day of [39, 47]) await sweepOn(s, day);
    assert.deepEqual(await transcriptRow(s), ['gone']);
    await leftAlone(s, 1);
  });

  test('one another hand removed before its days, there again with no task to name it, is a stray as any other', async () => {
    const s = await settled();
    const { task, names } = await transcriptKept(s);
    await sweepOn(s, 0);
    names(false);
    await letGoOn(s, 1, task, true);
    await sweepOn(s, 1);
    assert.deepEqual([await transcriptRow(s), await straysFound(s)], [['gone'], ['transcript claude/f/s-1']]);
  });

  test('a work folder, announced, half removed or gone, loses nothing of its run and is no finding', async () => {
    const s = await settled();
    engine().strays.length = 0;
    const [work, cache] = [plantedAt(s, `runs/${ID}/work/make/draft.md`), plantedAt(s, `runs/${ID}/cache/npm/x`)];
    await s.pass();
    for (const day of [0, 8]) await sweepOn(s, day);
    assert.ok(fs.existsSync(work) && fs.existsSync(cache), 'what is announced stands');
    const at = new Date(FIRST + 9 * DAY).toISOString();
    await run(s.door.runs.prune(RunId.read(ID), { at, worktrees: [], work: { at, bytes: 5 } }));
    fs.rmSync(path.join(s.home, 'runs', ID, 'work'), { recursive: true });
    for (const day of [9, 17]) await sweepOn(s, day);
    assert.ok(fs.existsSync(cache), 'the rest is the teardown’s to finish');
    await leftAlone(s, 0);
    await workRemoved(s.home, ID);
    await run(s.door.products.removed(ID, { kinds: ['work', 'cache'] }));
    await s.pass();
    for (const day of [18, 26]) await sweepOn(s, day);
    await leftAlone(s, 0);
  });
});
