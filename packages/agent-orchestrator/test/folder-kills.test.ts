/**
 * A finished run's work folder and transcripts, wherever the daemon that removes them is killed, and whoever asks something of the run
 * meanwhile. The real functions run over a keyspace in memory and a folder of scratch: the removal of the work folder killed before each
 * of its writes to the disk (`exploreKills`) and after each of its transactions; and the two orders a person's retry that goes on in a
 * session and the mark that lets its transcript go can commit in. A planted fault, the folder removed before the run is marked, shows
 * the search finds one. When each goes is `teardown-folders.test.ts`'s.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { StoreRoot } from '../src/config/root.store.ts';
import type { Keyspace } from '../src/keyspace/keyspace.store.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { workFoldersOf } from '../src/store-files/paths.store.ts';
import { workFolderRemoved } from '../src/teardown/folders.verb.ts';
import { aStore, ID, runOf, stepAt, storeOf, type Store } from './products-stage.ts';

const run = Effect.runPromise;
const workOf = (s: Store) => path.join(s.home, 'runs', ID, 'work');

/** A folder run that is over, with two files in its work folder. */
const over = async () => {
  const s = await aStore();
  const workspace = path.join(workOf(s), 'make');
  await run(s.door.runs.create(runOf({ make: { ...stepAt('make', true), workspace } })));
  fs.mkdirSync(path.join(workspace, 'deep'), { recursive: true });
  for (const file of ['a.md', 'deep/b.md']) fs.writeFileSync(path.join(workspace, file), 'left');
  await s.over();
  await s.pass();
  return s;
};

const rowOf = async (s: Store) => {
  const [row] = await run(s.door.runs.ended([ID]));
  assert.ok(row, 'the run has ended');
  return row;
};

/** One removal as the sweep makes it, off the row as it reads now, over the door of `ks`. */
const removal = async (s: Store, ks: Keyspace = s.ks) =>
  run(
    workFolderRemoved(await rowOf(s), Date.now()).pipe(
      Effect.provideService(StoreRoot, s.home),
      Effect.provideService(RunDoor, storeOf(s.ks, s.home, ks).door),
    ),
  );

/** What the next sweep does: it finishes a removal the run is marked with, and begins none. */
const nextSweep = async (s: Store) => {
  if ((await rowOf(s)).work !== null) await removal(s);
};

/** What is wrong once the next sweep has passed: a folder gone from a run not marked, or one marked that still stands. */
const wrongWith = async (s: Store) => {
  const marked = (await rowOf(s)).work !== null;
  const files = fs.existsSync(workOf(s)) ? fs.readdirSync(workOf(s), { recursive: true }).length : 0;
  if (marked) return files === 0 ? null : 'marked, and its files still stand';
  return files === 4 ? null : 'not marked, and files of it are gone';
};

/**
 * The removal of the folder with the run marked first or not, killed before each write to the disk: `workRemoved`'s folders in its order,
 * removed at once, since the search cuts only such writes.
 */
const world = (marked: boolean) => async () => {
  const s = await over();
  if (marked)
    await run(s.door.runs.prune(ID, { at: new Date().toISOString(), worktrees: [], work: { at: new Date().toISOString(), bytes: 8 } }));
  return {
    program: () => {
      for (const folder of workFoldersOf(s.home, ID)) fs.rmSync(folder, { recursive: true, force: true });
    },
    recovery: () => nextSweep(s),
    invariant: () => wrongWith(s),
  };
};

test('killed before any write to the disk, the next sweep finishes the removal', async () => {
  await exploreKills(world(true));
});

test('REFUSED: a folder removed before its run is marked is found gone from a run nobody says so of', async () => {
  await assert.rejects(exploreKills(world(false)), (err) => err instanceof NotExplored && err.verdict.status === 'broken');
});

test('killed after the mark, the next sweep finishes, and the rows say the folder gone', async () => {
  const s = await over();
  const cut = new Promise<void>((resolve, reject) => {
    const ks: Keyspace = {
      ...s.ks,
      within: (body) =>
        Effect.andThen(
          s.ks.within(body),
          Effect.andThen(
            Effect.sync(() => resolve()),
            Effect.never,
          ),
        ),
    };
    removal(s, ks).then(() => reject(new Error('it was not cut')), reject);
  });
  await cut;
  assert.ok(fs.existsSync(workOf(s)), 'the mark is put before anything goes');
  await nextSweep(s);
  assert.equal(await wrongWith(s), null);
  const there = await run(s.ks.rows.all("SELECT name FROM run_folders WHERE kind = 'work' AND state = 'there'"));
  assert.deepEqual(there, []);
});

test('of a retry that goes on in a session and the mark that lets it go, the first to commit holds, and the other is refused', async () => {
  const task = stepAt('make', true).taskId;
  const mark = { at: new Date().toISOString(), tasks: [task], bytes: 1 };
  const ask = { kind: 'retry', of: 'try', ask: { step: 'make', try: 2, mode: 'continue', at: mark.at }, continues: task } as const;
  const [asked, let_] = [await over(), await over()];
  const before = (await rowOf(asked)).stamp;
  assert.equal((await run(asked.door.asks.write(ID, ask))).written, true);
  assert.equal(await run(asked.door.runs.letGo(ID, mark, before)), false, 'the retry moved the run: its transcript stays');

  assert.equal(await run(let_.door.runs.letGo(ID, mark, (await rowOf(let_)).stamp)), true);
  const late = await run(let_.door.asks.write(ID, ask));
  assert.deepEqual([late.written, 'letGo' in late && late.letGo], [false, true]);
});
