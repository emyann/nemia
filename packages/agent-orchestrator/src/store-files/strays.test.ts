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
import { straysPruned } from './strays.verb.ts';

const run = Effect.runPromise;
const engine = eachTest(testEngine);

const sweepOn = (s: Store, day: number, memory = freshDiskMemory()) => sweptOn(s, engine(), day, memory);

/** A person's `nemia prune --strays` on `day`. */
const prunedBy = (s: Store, day: number, preview: boolean) =>
  placedOn(s, engine(), day, straysPruned({ kind: 'user', name: 'owner' }, preview));

const reasonsOf = async (s: Store) => (await strayLinesOf(s)).map(({ reason }) => reason);

/** A store with one run that is over, the one file its step left listed. */
const settled = async () => {
  const s = await aStore();
  await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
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
    for (const day of [0, 1, 8, 9]) await sweepOn(s, day);
    assert.deepEqual(
      [closeout, tree, checkout].map((at) => fs.existsSync(at)),
      [false, false, true],
    );
    assert.equal(fs.existsSync(path.join(s.home, 'worktrees', 'gone')), false);
    assert.deepEqual(await straysFound(s), ['run-worktrees cloned']);
    assert.deepEqual((await reasonsOf(s)).sort(), ['StrayFilesFound', 'StrayFilesFound', 'StrayFilesRemoved']);
    const { strays } = await prunedBy(s, 9, false);
    assert.deepEqual(
      strays.map(({ path: at, repository, removed }) => [at, repository, removed]),
      [['worktrees/cloned', true, false]],
    );
    assert.ok(fs.existsSync(checkout));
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
    for (const day of [0, 8, 30]) await sweepOn(s, day);
    assert.ok([...newer, closeout].every((at) => fs.existsSync(at)));
    const lines = await strayLinesOf(s);
    assert.deepEqual(
      lines.map(({ reason, waits }) => [reason, waits]),
      [['StrayFilesFound', 'person']],
    );
    assert.ok(lines[0]?.note.includes('nemia prune --strays'));

    const listed = await prunedBy(s, 30, true);
    assert.deepEqual(
      listed.strays.map(({ path: at, removed }) => [at, removed]),
      [
        ['checks/ae_newer.closeout.json', false],
        ['runs/r-7', false],
        ['runs/r-8', false],
      ],
    );
    assert.ok([...newer, closeout].every((at) => fs.existsSync(at)));
    const pruned = await prunedBy(s, 30, false);
    assert.ok(pruned.strays.every((one) => one.removed));
    assert.ok([...newer, closeout].every((at) => !fs.existsSync(at)));
    assert.deepEqual(await reasonsOf(s), ['StrayFilesFound', 'StrayFilesRemoved']);
    assert.deepEqual(await straysFound(s), []);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept' } });
  });

  test('the newer database put back ends the finding, and the runs stay', async () => {
    const s = await settled();
    const at = plantedAt(s, 'runs/r-7/artifacts/make/a.md');
    await sweepOn(s, 0);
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
    await sweepOn(s, 0);
    const agent = { kind: 'session', task: 'ae_x' } as never;
    const refused = await placedOn(s, engine(), 0, Effect.flip(straysPruned(agent, false)));
    assert.equal(refused._tag, 'Forbidden');
    assert.ok(fs.existsSync(at));
    assert.equal((await placedOn(s, engine(), 0, straysPruned(agent, true))).strays.length, 1);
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

/** The harness folder of the factory `name`, made. */
const folderOf = (s: Store, name: string) => {
  const at = path.join(s.home, 'factories', name, 'harness', 'claude');
  fs.mkdirSync(at, { recursive: true });
  return at;
};
const left = (folder: string, sessionId: string) =>
  engine().strays.push({ harness: 'claude', folder, sessionId, bytes: 7, writtenAt: new Date(FIRST - 90 * DAY).toISOString() });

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
});
