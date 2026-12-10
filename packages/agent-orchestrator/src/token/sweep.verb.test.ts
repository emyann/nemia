/**
 * The token sweep over a store of its own, the Run door in memory and the engine's stand-in, each task filed and settled through it: a
 * token whose task settled is deleted and its step's current try's is kept; a token minted before its task is filed, or filed and not
 * yet named by its run's record, is kept; a check's token goes once its check task settled; a token of a run called off, or of a run
 * forgotten through the Run door, goes though its task was never filed; a token that names no run (Nemia's) stays while its task runs
 * and goes once it settles; and a sweep restarted halfway, with a memory of nothing, finishes the work and deletes nothing twice.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from '../../test/placed.ts';
import { aRun } from '../../test/run-walks.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { runDoorMemory } from '../runs/memory.store.ts';
import { EngineService, engineOf } from '../runtime-client.ts';
import type { Run } from '../record/record.ts';
import { freshTokenSweepMemory, tokenSweepOnce, type TokenSweepMemory } from './sweep.verb.ts';
import { mintToken, readToken, tokenDoorAt } from './token.store.ts';

const ROOT = scratch('wf-token-sweep-');
const door = eachTest(runDoorMemory);
const engine = eachTest(testEngine);

/** A store of its own under the scratch root, so each test reads only the tokens it minted. */
const aStore = () => fs.mkdtempSync(path.join(ROOT, 'store-'));

/** Files each task of `tasks` in the engine's stand-in, and settles those whose phase is not null. */
const filed = async (tasks: Readonly<Record<string, 'failed' | 'stopped' | 'succeeded' | null>>) => {
  const e = engineOf(engine().layer);
  for (const [id, phase] of Object.entries(tasks)) {
    await Effect.runPromise(e.file({ id, brief: 'Do it.', cwd: '/r', harness: 'claude' }));
    if (phase !== null) engine().settle(id, phase);
  }
};

/** A token minted for `task`, of `run` and `step` (none: Nemia's). */
const minted = (home: string, task: string, run: string | null, step: string | null) =>
  mintToken(home, { agent: 'implementer', holds: 'agent', factory: null, run, workflow: null, step, attempt: 1, task });

/** Whether the store still keeps the record of `token`. */
const kept = (home: string, token: string) => readToken(home, token) !== null;

/** One sweep pass of `limit` tokens over the run records `runs`, those of `forget` then forgotten, and the stand-in engine; what it answered. */
const swept = async (
  home: string,
  runs: readonly Run[],
  more: { memory?: TokenSweepMemory; limit?: number; forget?: readonly string[] } = {},
) =>
  Effect.runPromise(
    Effect.gen(function* () {
      for (const run of runs) yield* (yield* RunDoor).runs.create(run);
      for (const id of more.forget ?? []) yield* (yield* RunDoor).runs.forget(RunId.read(id));
      return yield* tokenSweepOnce(more.memory ?? freshTokenSweepMemory(), more.limit);
    }).pipe(Effect.provide(door()), Effect.provide(tokenDoorAt(home)), Effect.provideService(EngineService, engineOf(engine().layer))),
  );

/** A run whose implement step's current task is `task`, called off at `cancelledAt` and with the check task `check`, where given. */
const runAt = (id: string, task: string, more: { cancelledAt?: string; check?: string } = {}) =>
  ({
    ...aRun(id),
    steps: {
      implement: {
        taskId: task,
        ...(task === `${id}-implement` ? {} : { tries: [{ taskId: `${id}-implement`, cause: 'fresh' }] }),
        workspace: '/w',
        branch: 'b',
        ...(more.check === undefined ? {} : { check: { taskId: more.check } }),
      },
      review: { taskId: null },
    },
    ...(more.cancelledAt === undefined ? {} : { cancelledAt: more.cancelledAt }),
  }) satisfies Run as Run;

test("a step's first try, settled, has its token deleted and its second, filed, keeps its own", async () => {
  const home = aStore();
  const first = minted(home, 'r-1-implement', 'r-1', 'implement');
  const second = minted(home, 'r-1-implement-try2', 'r-1', 'implement');
  await filed({ 'r-1-implement': 'failed', 'r-1-implement-try2': null });
  const answered = await swept(home, [runAt('r-1', 'r-1-implement-try2')]);
  assert.equal(answered.removed, 1);
  assert.equal(kept(home, first), false, 'the first try ended');
  assert.equal(kept(home, second), true, 'the second runs');
});

test('a token minted before its task is filed, or filed and not yet named by its run, is kept', async () => {
  const home = aStore();
  const unfiled = minted(home, 'r-2-try-2', 'r-2', 'implement');
  const unnamed = minted(home, 'r-2-try-3', 'r-2', 'implement');
  await filed({ 'r-2-implement': null, 'r-2-try-3': null });
  const answered = await swept(home, [runAt('r-2', 'r-2-implement')]);
  assert.equal(answered.removed, 0);
  assert.equal(kept(home, unfiled), true, 'its task is not filed yet');
  assert.equal(kept(home, unnamed), true, "its run's record does not name it yet");
});

test("a check's token goes once its check task settles, a called-off run's and a forgotten run's go though their tasks were never filed", async () => {
  const home = aStore();
  const check = minted(home, 'r-3-check', 'r-3', 'implement');
  const called = minted(home, 'r-4-implement', 'r-4', 'implement');
  const forgotten = minted(home, 'r-5-implement', 'r-5', 'implement');
  await filed({ 'r-3-check': 'succeeded' });
  const runs = [
    runAt('r-3', 'r-3-implement', { check: 'r-3-check' }),
    runAt('r-4', 'r-4-implement', { cancelledAt: '2026-10-01T00:00:00.000Z' }),
    runAt('r-5', 'r-5-implement'),
  ];
  const answered = await swept(home, runs, { forget: ['r-5'] });
  assert.equal(answered.removed, 3);
  for (const token of [check, called, forgotten]) assert.equal(kept(home, token), false);
});

test('a token that names no run stays while its task runs and goes once it settles', async () => {
  const home = aStore();
  const keeper = minted(home, 'nemia-1', null, null);
  await filed({ 'nemia-1': null });
  assert.equal((await swept(home, [])).removed, 0);
  assert.equal(kept(home, keeper), true);
  engine().settle('nemia-1', 'stopped');
  assert.equal((await swept(home, [])).removed, 1);
  assert.equal(kept(home, keeper), false);
});

test('a sweep restarted halfway finishes the work, deletes nothing twice and leaves the live token', async () => {
  const home = aStore();
  const ended = Array.from({ length: 5 }, (_, i) => minted(home, `r-6-old-${i}`, 'r-6', 'implement'));
  const live = minted(home, 'r-6-implement-try2', 'r-6', 'implement');
  await filed({ ...Object.fromEntries(ended.map((_, i) => [`r-6-old-${i}`, 'failed' as const])), 'r-6-implement-try2': null });
  const run = runAt('r-6', 'r-6-implement-try2');
  const removed: number[] = [];
  for (let n = 0; n < 8; n++) {
    removed.push((await swept(home, n === 0 ? [run] : [], { limit: 2 })).removed);
    if (removed.at(-1) === 0) break;
  }
  assert.equal(
    removed.reduce((x, y) => x + y, 0),
    5,
  );
  assert.equal(kept(home, live), true);
  for (const token of ended) assert.equal(kept(home, token), false);
});
