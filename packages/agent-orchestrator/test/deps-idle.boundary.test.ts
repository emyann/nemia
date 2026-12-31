/**
 * The daemon's clearing of a resting run's installed dependencies (`clearIdleDeps`): a run found at rest keeps its `node_modules`
 * until it has rested `DEPS_IDLE` at one stamp, then each is moved out of the worktree and removed, the checkout beside it untouched; a run
 * that moves starts its clock again, a process at work in a worktree keeps it, and `WF_KEEP_WORKTREES` keeps it. `depsIdle` itself is
 * proved by its contract (`contracts/deps-idle.contract.ts`); this holds the sweep's wiring, on a scratch store and a steered clock.
 */
import { plantRun, runRecord } from '../testing.ts';
import { storeGiven } from './config-given.ts';
import { clockAt } from './steered.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { clearIdleDeps, DEPS_A_SWEEP, DEPS_IDLE, freshDepsMemory } from '../src/forget/prune/deps.verb.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { recordIn, runStatusesWritten } from '../src/run-status/run-status.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { runCache } from '../src/store-files/paths.store.ts';
import { installTaskId } from '../src/workspace/install.ts';
import type { Answered } from '../src/forget/prune/prune.ts';
import type { Run } from '../src/run.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-deps-idle-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
/** The hour a run rests before its dependencies are cleared, as the person approved it, written out. */
const HOUR = 60 * 60 * 1000;
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_RUNS: undefined, WF_KEEP_WORKTREES: undefined };

const aRun = (id: string, brief = 'add a flag') =>
  ({
    id,
    repo: '/repo',
    workspace: '/repo',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief,
    workflowDir: '/repo/workflows/dev',
    steps: { implement: { taskId: `${id}-implement`, workspace: path.join(ROOT, 'worktrees', id, 'run'), branch: `wf/${id}/implement` } },
    createdAt: '2026-09-01T00:00:00.000Z',
  }) satisfies Run;

/** A run planted at the store, with a worktree `run` holding a tracked file and a `node_modules` with one package. */
const planted = (id: string) => {
  plantRun(ROOT, id, JSON.stringify(aRun(id)));
  const worktree = path.join(ROOT, 'worktrees', id, 'run');
  fs.mkdirSync(path.join(worktree, 'node_modules', 'left-pad'), { recursive: true });
  fs.writeFileSync(path.join(worktree, 'node_modules', 'left-pad', 'index.js'), 'module.exports = 1;\n');
  fs.writeFileSync(path.join(worktree, 'package.json'), '{}\n');
  return worktree;
};

const answer = (id: string, atRest = true) =>
  ({ run: runRecord(ROOT, id), status: atRest ? 'failed' : 'running', feed: atRest ? { atRest: true } : {} }) satisfies Answered;

const sweep = (ids: readonly string[], memory: ReturnType<typeof freshDepsMemory>, time: { now: number }, env: Env = ENV, rest = true) =>
  Effect.runPromise(
    clearIdleDeps(
      ids.map((id) => answer(id, rest)),
      memory,
    ).pipe(storeGiven(ROOT, env), Effect.provide(clockAt(time))),
  );

const hasModules = (worktree: string) => fs.existsSync(path.join(worktree, 'node_modules'));

/** Whether the run `id`'s row is open, as the working set reads it. */
const isOpen = (id: string) =>
  Effect.runPromise(Effect.flatMap(RunDoor, (door) => door.runs.opened()).pipe(storeGiven(ROOT, ENV))).then((ids) => ids.includes(id));

/** The run `id` taken out of the working set, as the store step closes a finished run's row at the stamp it read. */
const closed = (id: string) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const runs = (yield* RunDoor).runs;
      const stamp = yield* runs.stamp(RunId.read(id));
      assert.ok(stamp !== undefined, `${id} has a stamp`);
      return yield* runs.close(RunId.read(id), stamp);
    }).pipe(storeGiven(ROOT, ENV)),
  );

/** The run `id` observed in `state`, as the run controller writes its status: its row's stamp and its opening stay as they were. */
const observed = (id: string, state: 'finished' | 'inFlight') =>
  Effect.runPromise(
    Effect.gen(function* () {
      const doc = recordIn(
        JSON.stringify({
          metadata: { name: id, namespace: 'default', creationTimestamp: '2026-09-01T00:00:00.000Z', labels: {} },
          spec: { steps: [] },
          status: {
            phase: state === 'finished' ? 'succeeded' : 'running',
            state,
            outcome: state === 'finished' ? 'succeeded' : null,
            finishedAt: state === 'finished' ? '2026-09-01T01:00:00.000Z' : null,
          },
        }),
      );
      assert.ok(doc !== null, `${id}'s status reads as one`);
      return yield* runStatusesWritten(new Map([[id, doc]]));
    }).pipe(storeGiven(ROOT, ENV)),
  );

/** The run `id` written again through the door, as a try writes it: its stamp moves and its row opens. */
const triedAgain = (id: string) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const runs = (yield* RunDoor).runs;
      const run = yield* runs.find(RunId.read(id));
      assert.ok(run !== undefined, `${id} is in the store`);
      return yield* runs.rewrite({ ...run, brief: 'tried again' });
    }).pipe(storeGiven(ROOT, ENV)),
  );

describe('a resting run keeps its dependencies for an hour, then they go', () => {
  test('the hour is an hour', () => {
    assert.equal(DEPS_IDLE, HOUR);
  });

  test('the first sweep starts the clock, one before the hour keeps them, one past it clears them and leaves the checkout', async () => {
    const worktree = planted('d-idle');
    const memory = freshDepsMemory();
    const time = { now: 0 };
    assert.deepEqual(await sweep(['d-idle'], memory, time), []);
    time.now = HOUR - 1;
    assert.deepEqual(await sweep(['d-idle'], memory, time), []);
    assert.ok(hasModules(worktree));
    time.now = HOUR;
    assert.deepEqual(await sweep(['d-idle'], memory, time), ['d-idle']);
    assert.equal(hasModules(worktree), false);
    assert.ok(fs.existsSync(path.join(worktree, 'package.json')), 'the checkout is kept');
    assert.deepEqual(fs.readdirSync(path.join(ROOT, 'worktrees', '.clearing')), [], 'what was moved aside is removed');
  });

  test("the run's cache goes with its dependencies, and a run whose install is at work keeps both", async () => {
    const memory = freshDepsMemory();
    const time = { now: 0 };
    const [idle, waiting] = ['d-cached', 'd-installing'].map((id) => {
      const worktree = planted(id);
      const cache = runCache(ROOT, id);
      fs.mkdirSync(path.join(cache, 'npm'), { recursive: true });
      return { id, worktree, cache };
    });
    assert.ok(idle && waiting);
    const installs = {
      [waiting.worktree]: { task: installTaskId(waiting, waiting.worktree, 1), filed: 1, told: false, because: 'node_modules' },
    };
    plantRun(ROOT, waiting.id, JSON.stringify({ ...aRun(waiting.id), installs }));
    await sweep([idle.id, waiting.id], memory, time);
    time.now = HOUR;
    assert.deepEqual(await sweep([idle.id, waiting.id], memory, time), [idle.id]);
    assert.deepEqual([hasModules(idle.worktree), fs.existsSync(idle.cache)], [false, false]);
    assert.deepEqual([hasModules(waiting.worktree), fs.existsSync(waiting.cache)], [true, true]);
  });

  test('a run not at rest keeps its dependencies at any time, and no clock', async () => {
    const worktree = planted('d-busy');
    await observed('d-busy', 'inFlight');
    const memory = freshDepsMemory();
    const time = { now: 0 };
    await sweep(['d-busy'], memory, time, ENV, false);
    time.now = HOUR * 5;
    assert.deepEqual(await sweep(['d-busy'], memory, time, ENV, false), []);
    assert.ok(hasModules(worktree));
    assert.equal(memory.resting.has('d-busy'), false);
  });

  test('a run that moves starts its clock again', async () => {
    const worktree = planted('d-moved');
    const memory = freshDepsMemory();
    const time = { now: 0 };
    await sweep(['d-moved'], memory, time);
    plantRun(ROOT, 'd-moved', JSON.stringify(aRun('d-moved', 'a different brief')));
    time.now = HOUR;
    assert.deepEqual(await sweep(['d-moved'], memory, time), [], 'its stamp moved, so the hour starts here');
    assert.ok(hasModules(worktree));
    time.now = HOUR * 2;
    assert.deepEqual(await sweep(['d-moved'], memory, time), ['d-moved']);
  });

  test('a finished run out of the working set has them cleared an hour after a sweep first finds it, the checkout kept', async () => {
    const worktree = planted('d-left');
    assert.equal(await closed('d-left'), true);
    const memory = freshDepsMemory();
    const time = { now: 0 };
    assert.deepEqual(await sweep([], memory, time), []);
    time.now = HOUR - 1;
    assert.deepEqual(await sweep([], memory, time), []);
    assert.ok(hasModules(worktree));
    time.now = HOUR;
    assert.deepEqual(await sweep([], memory, time), ['d-left']);
    assert.equal(hasModules(worktree), false);
    assert.ok(fs.existsSync(path.join(worktree, 'package.json')), 'the checkout is kept');
  });

  test('a run open in the store but not in the pass keeps its dependencies: it may be in flight', async () => {
    const worktree = planted('d-open');
    await triedAgain('d-open');
    await observed('d-open', 'inFlight');
    assert.equal(await isOpen('d-open'), true);
    const memory = freshDepsMemory();
    const time = { now: 0 };
    await sweep([], memory, time);
    time.now = HOUR * 2;
    assert.deepEqual(await sweep([], memory, time), []);
    assert.ok(hasModules(worktree));
  });

  test('a finished run whose row stays open has them cleared an hour after a sweep first finds it, the checkout kept', async () => {
    const worktree = planted('d-open-finished');
    await triedAgain('d-open-finished');
    assert.equal(await observed('d-open-finished', 'finished'), 1);
    assert.equal(await isOpen('d-open-finished'), true, 'its row stays open: its worktrees are not freed');
    const memory = freshDepsMemory();
    const time = { now: 0 };
    assert.deepEqual(await sweep([], memory, time), []);
    time.now = HOUR - 1;
    assert.deepEqual(await sweep([], memory, time), []);
    assert.ok(hasModules(worktree));
    time.now = HOUR;
    assert.deepEqual(await sweep([], memory, time), ['d-open-finished']);
    assert.equal(hasModules(worktree), false);
    assert.ok(fs.existsSync(path.join(worktree, 'package.json')), 'the checkout is kept');
  });

  test('a finished run the pass answers but does not find at rest has them cleared an hour after a sweep first finds it', async () => {
    const worktree = planted('d-judged-finished');
    assert.equal(await observed('d-judged-finished', 'finished'), 1);
    const memory = freshDepsMemory();
    const time = { now: 0 };
    assert.deepEqual(await sweep(['d-judged-finished'], memory, time, ENV, false), []);
    time.now = HOUR - 1;
    assert.deepEqual(await sweep(['d-judged-finished'], memory, time, ENV, false), []);
    assert.ok(hasModules(worktree));
    time.now = HOUR;
    assert.deepEqual(await sweep(['d-judged-finished'], memory, time, ENV, false), ['d-judged-finished']);
    assert.equal(hasModules(worktree), false);
  });

  test('a finished run tried again keeps its dependencies', async () => {
    const worktree = planted('d-again');
    assert.equal(await closed('d-again'), true);
    const memory = freshDepsMemory();
    const time = { now: 0 };
    await sweep([], memory, time);
    await triedAgain('d-again');
    assert.equal(await isOpen('d-again'), true, 'a try opens its row');
    time.now = HOUR * 2;
    assert.deepEqual(await sweep([], memory, time), []);
    assert.ok(hasModules(worktree));
  });

  test('WF_KEEP_WORKTREES keeps the dependencies', async () => {
    const worktree = planted('d-kept');
    const memory = freshDepsMemory();
    const time = { now: 0 };
    const keeping: Env = { ...ENV, WF_KEEP_WORKTREES: '1' };
    await sweep(['d-kept'], memory, time, keeping);
    time.now = HOUR * 2;
    assert.deepEqual(await sweep(['d-kept'], memory, time, keeping), []);
    assert.ok(hasModules(worktree));
  });

  test('a sweep clears at most DEPS_A_SWEEP runs, and the rest on the next', async () => {
    const ids = Array.from({ length: DEPS_A_SWEEP + 1 }, (_, k) => `d-many-${k}`);
    const worktrees = ids.map(planted);
    const memory = freshDepsMemory();
    const time = { now: 0 };
    await sweep(ids, memory, time);
    time.now = HOUR;
    assert.equal((await sweep(ids, memory, time)).length, DEPS_A_SWEEP);
    assert.equal((await sweep(ids, memory, time)).length, 1);
    assert.deepEqual(
      worktrees.map(hasModules),
      ids.map(() => false),
    );
  });

  test('a node_modules that is one link is left as it is', async () => {
    const worktree = planted('d-link');
    fs.rmSync(path.join(worktree, 'node_modules'), { recursive: true });
    const target = path.join(ROOT, 'elsewhere');
    fs.mkdirSync(target, { recursive: true });
    fs.symlinkSync(target, path.join(worktree, 'node_modules'));
    const memory = freshDepsMemory();
    const time = { now: 0 };
    await sweep(['d-link'], memory, time);
    time.now = HOUR;
    assert.deepEqual(await sweep(['d-link'], memory, time), []);
    assert.ok(fs.lstatSync(path.join(worktree, 'node_modules')).isSymbolicLink());
  });

  test('a process working in the worktree keeps its dependencies until it is gone', async () => {
    const worktree = planted('d-held');
    const child = spawn('sleep', ['600'], { cwd: worktree, stdio: 'ignore' });
    try {
      const memory = freshDepsMemory();
      const time = { now: 0 };
      await sweep(['d-held'], memory, time);
      time.now = HOUR;
      assert.deepEqual(await sweep(['d-held'], memory, time), []);
      assert.ok(hasModules(worktree));
      child.kill();
      await new Promise((resolve) => child.once('exit', resolve));
      assert.deepEqual(await sweep(['d-held'], memory, time), ['d-held']);
      assert.equal(hasModules(worktree), false);
    } finally {
      child.kill();
    }
  });
});
