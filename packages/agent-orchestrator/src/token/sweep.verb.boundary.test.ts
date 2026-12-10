/**
 * The token sweep over a store of its own, the Run door in memory and an engine made by hand that answers the views a test gives it (a
 * task's settling is the subject, which the engine's stand-in cannot be put at without running a session): a token whose task
 * settled is deleted and its step's current try's is kept; a token minted before its task is filed, or filed and not yet named by its
 * run's record, is kept; a check's token goes once its check task settled; a token of a run called off, or of a run the store holds no
 * record of, goes though its task was never filed; a token that names no run (Nemia's) stays while its task runs and goes once it
 * settles; and a sweep restarted halfway, with a memory of nothing, finishes the work and deletes nothing twice.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import type { TaskView } from 'agent-runtime';
import { eachTest } from '../../test/placed.ts';
import { aRun } from '../../test/run-walks.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { runDoorMemory } from '../runs/memory.store.ts';
import { EngineService, engineOf } from '../runtime-client.ts';
import type { Run } from '../record/record.ts';
import { freshTokenSweepMemory, tokenSweepOnce } from './sweep.verb.ts';
import { mintToken, readToken, tokenDoorAt } from './token.store.ts';

const ROOT = scratch('wf-token-sweep-');
const door = eachTest(runDoorMemory);
const engine = eachTest(testEngine);

/** A store of its own under the scratch root, so each test reads only the tokens it minted. */
const aStore = () => fs.mkdtempSync(path.join(ROOT, 'store-'));

/** What the engine says of each task: filed, and settled where `settled`; a task not named is not filed. */
type Views = Map<string, { readonly settled: string | null }>;

/** An engine whose list answers the views of `views` and no other task. */
const engineOver = (views: Views) => ({
  ...engineOf(engine().layer),
  list: (ids?: readonly string[]) =>
    Effect.succeed({
      views: (ids ?? []).flatMap((id) => {
        const v = views.get(id);
        return v === undefined
          ? []
          : [
              {
                id,
                phase: v.settled ?? 'running',
                state: { filedAt: '2026-10-06T08:00:00.000Z', settled: v.settled, stopRequested: false, attempts: [] },
              },
            ];
      }) as unknown as TaskView[],
      unreadable: [],
    }),
});

/** A token minted for `task`, of `run` and `step` (none: Nemia's). */
const minted = (home: string, task: string, run: string | null, step: string | null) =>
  mintToken(home, { agent: 'implementer', holds: 'agent', factory: null, run, workflow: null, step, attempt: 1, task });

/** Whether the store still keeps the record of `token`. */
const kept = (home: string, token: string) => readToken(home, token) !== null;

/** `passes` sweep passes of `limit` tokens each, over the run records `runs` and the engine's `views`; what each answered. */
const swept = async (home: string, runs: readonly Run[], views: Views, memory = freshTokenSweepMemory(), limit?: number) =>
  Effect.runPromise(
    Effect.gen(function* () {
      for (const run of runs) yield* (yield* RunDoor).runs.create(run);
      return yield* tokenSweepOnce(memory, limit);
    }).pipe(Effect.provide(door()), Effect.provide(tokenDoorAt(home)), Effect.provideService(EngineService, engineOver(views))),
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
  const views: Views = new Map([
    ['r-1-implement', { settled: 'failed' }],
    ['r-1-implement-try2', { settled: null }],
  ]);
  const answered = await swept(home, [runAt('r-1', 'r-1-implement-try2')], views);
  assert.equal(answered.removed, 1);
  assert.equal(kept(home, first), false, 'the first try ended');
  assert.equal(kept(home, second), true, 'the second runs');
});

test('a token minted before its task is filed, or filed and not yet named by its run, is kept', async () => {
  const home = aStore();
  const unfiled = minted(home, 'r-2-try-2', 'r-2', 'implement');
  const unnamed = minted(home, 'r-2-try-3', 'r-2', 'implement');
  const views: Views = new Map([
    ['r-2-implement', { settled: null }],
    ['r-2-try-3', { settled: null }],
  ]);
  const answered = await swept(home, [runAt('r-2', 'r-2-implement')], views);
  assert.equal(answered.removed, 0);
  assert.equal(kept(home, unfiled), true, 'its task is not filed yet');
  assert.equal(kept(home, unnamed), true, "its run's record does not name it yet");
});

test("a check's token goes once its check task settles, a called-off run's and a forgotten run's go though their tasks were never filed", async () => {
  const home = aStore();
  const check = minted(home, 'r-3-check', 'r-3', 'implement');
  const called = minted(home, 'r-4-implement', 'r-4', 'implement');
  const forgotten = minted(home, 'r-5-try-1', 'r-5', 'implement');
  const checked = runAt('r-3', 'r-3-implement', { check: 'r-3-check' });
  const views: Views = new Map([['r-3-check', { settled: 'succeeded' }]]);
  const answered = await swept(home, [checked, runAt('r-4', 'r-4-implement', { cancelledAt: '2026-10-01T00:00:00.000Z' })], views);
  assert.equal(answered.removed, 3);
  for (const token of [check, called, forgotten]) assert.equal(kept(home, token), false);
});

test('a token that names no run stays while its task runs and goes once it settles', async () => {
  const home = aStore();
  const keeper = minted(home, 'nemia-1', null, null);
  const views: Views = new Map([['nemia-1', { settled: null }]]);
  assert.equal((await swept(home, [], views)).removed, 0);
  assert.equal(kept(home, keeper), true);
  views.set('nemia-1', { settled: 'stopped' });
  assert.equal((await swept(home, [], views)).removed, 1);
  assert.equal(kept(home, keeper), false);
});

test('a sweep restarted halfway finishes the work, deletes nothing twice and leaves the live token', async () => {
  const home = aStore();
  const ended = Array.from({ length: 5 }, (_, i) => minted(home, `r-6-old-${i}`, 'r-6', 'implement'));
  const live = minted(home, 'r-6-implement-try2', 'r-6', 'implement');
  const views: Views = new Map(ended.map((_, i) => [`r-6-old-${i}`, { settled: 'failed' }]));
  views.set('r-6-implement-try2', { settled: null });
  const run = runAt('r-6', 'r-6-implement-try2');
  const removed: number[] = [];
  for (let n = 0; n < 8; n++) {
    removed.push((await swept(home, n === 0 ? [run] : [], views, freshTokenSweepMemory(), 2)).removed);
    if (removed.at(-1) === 0) break;
  }
  assert.equal(
    removed.reduce((a, b) => a + b, 0),
    5,
  );
  assert.equal(kept(home, live), true);
  for (const token of ended) assert.equal(kept(home, token), false);
});
