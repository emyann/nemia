/**
 * What the disk sweep hands the layer that keeps the rows of the folders of a run (`diskOnce`, `products.measured`): the sizes the one walk
 * read of a run at rest, and the transcripts the runtime names of any run. On a store of scratch and the runtime's stand-in, its sizes
 * planted. What is written of what was handed is `src/store-files/folders.test.ts`'s.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from '../../test/placed.ts';
import { aStore, ID, runOf, stepAt, type Store } from '../../test/products-stage.ts';
import { StoreRoot } from '../config/root.store.ts';
import { walk } from '../forget/prune/freed.store.ts';
import { engineOf, over } from '../runtime-client.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { storeRoots } from './disk.store.ts';
import { diskOnce, freshDiskMemory } from './disk.verb.ts';

const run = Effect.runPromise;
const engine = eachTest(testEngine);

/** A sweep of the store `s` that remembers `memory`, by no pass's answers, as the first sweep after a start. */
const sweepOf = (s: Store, memory = freshDiskMemory()) =>
  run(
    diskOnce([], memory).pipe(
      over(engineOf(engine().layer)),
      Effect.provideService(RunDoor, s.door),
      Effect.provideService(StoreRoot, s.home),
    ),
  );

/** A run whose step worked in a worktree of two files and its installs. */
const worked = async () => {
  const s = await aStore();
  await run(s.door.runs.create(runOf({ make: { taskId: null } })));
  await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true) })));
  for (const [at, size] of [
    ['src/a.ts', 100],
    ['b.md', 11],
    ['node_modules/x/index.js', 2000],
    ['pkg/node_modules/y/index.js', 300],
  ] as const) {
    const file = path.join(s.home, 'worktrees', ID, 'make', at);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'x'.repeat(size));
  }
  await s.pass();
  return s;
};

const sizesOf = async (s: Store) =>
  Object.fromEntries(
    (
      await run(
        s.ks.rows.all<{ at: string; size: number | null }>(
          "SELECT kind || '/' || name AS at, size FROM run_folders WHERE state = 'there' ORDER BY at",
        ),
      )
    ).map(({ at, size }) => [at, size]),
  );

const TREES = { 'dependencies/make': 2000, 'worktree/make': 411 };

test('a run is measured once it rests, by the walk that reads each name once, and again only once it changed', async () => {
  const s = await worked();
  const memory = freshDiskMemory();
  await sweepOf(s, memory);
  assert.deepEqual(await sizesOf(s), { 'dependencies/make': null, 'worktree/make': null }, 'a run at work has no size');

  await s.over();
  const roots = storeRoots(s.home).flatMap((root) => (root.own === undefined ? [root.path] : []));
  const { names } = await sweepOf(s, memory);
  assert.deepEqual(await sizesOf(s), TREES);
  assert.equal(names, (await run(walk(roots))).names);

  const listing = vi.spyOn(fs, 'readdirSync');
  try {
    const head = await run(s.ks.head);
    await sweepOf(s, memory);
    assert.equal(await run(s.ks.head), head, 'what was read before is not written again');
    const trees = path.join(s.home, 'worktrees', ID);
    assert.deepEqual(
      listing.mock.calls.map(([at]) => String(at)).filter((at) => at.startsWith(trees)),
      [],
      'a run over before the daemon started is walked once, not at each sweep',
    );
  } finally {
    listing.mockRestore();
  }

  fs.writeFileSync(path.join(s.home, 'worktrees', ID, 'make', 'b.md'), 'x'.repeat(12));
  await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true, { n: 2 }) })));
  await s.over();
  await sweepOf(s, memory);
  assert.deepEqual(await sizesOf(s), { ...TREES, 'worktree/make': 412 });
});

test('installs cleared from the root of a worktree leave its own size as it was, those deeper in it among it', async () => {
  const s = await worked();
  await s.over();
  await sweepOf(s);
  fs.rmSync(path.join(s.home, 'worktrees', ID, 'make', 'node_modules'), { recursive: true });
  await sweepOf(s);
  assert.deepEqual(await sizesOf(s), { 'worktree/make': 411 });
});

test('a folder removed by hand, which moves no stamp, is said gone by the next sweep, where the run has no other', async () => {
  const s = await worked();
  const memory = freshDiskMemory();
  await s.over();
  await sweepOf(s, memory);
  fs.rmSync(path.join(s.home, 'worktrees', ID), { recursive: true });
  await sweepOf(s, memory);
  assert.deepEqual(await sizesOf(s), {});
  const head = await run(s.ks.head);
  await sweepOf(s, memory);
  assert.equal(await run(s.ks.head), head);
});

test("a session's transcript has a row where the harness was handed its folder, and none where it is the machine user's own", async () => {
  const s = await worked();
  const task = stepAt('make', true).taskId;
  await run(engineOf(engine().layer).file({ id: task, brief: 'x', cwd: s.home, harness: 'claude' }));
  engine().keeps(task, {
    records: 50,
    sessions: [
      { name: task, sessionId: 'handed', place: 'Handed', bytes: 30 },
      { name: task, sessionId: 'own', place: 'UsersOwn', bytes: 20 },
    ],
  });
  await sweepOf(s);
  const rows = () =>
    run(
      s.ks.rows.all<{ name: string; task: string; size: number | null }>(
        "SELECT name, task, size FROM run_folders WHERE kind = 'transcript'",
      ),
    );
  assert.deepEqual(JSON.parse(JSON.stringify(await rows())), [{ name: 'handed', task, size: null }]);
  await s.over();
  await sweepOf(s);
  assert.deepEqual(JSON.parse(JSON.stringify(await rows())), [{ name: 'handed', task, size: 30 }]);
});
