/**
 * The run controller's pace (`runController`), on a steered clock, over the engine's stand-in whose own pass reports nothing but what a
 * case plants: a write of any key but the status the controller alone writes brings the next pass at the floor, before its four seconds;
 * a status write brings none; with no write, and a quiet pass whose own writes wake nothing, the timer alone brings the next pass at four
 * seconds; a pass whose runtime acted is followed at once, after the floor; and a lease that fails ends the loop. Its hand-off law,
 * `passMoved`, is proved by `contracts/pass-moved.contract.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, PubSub } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { steeredClock } from './steered.ts';
import { typed } from './typed.ts';
import type { Env } from '../src/config/config.store.ts';
import { runController } from '../src/controller/run.verb.ts';
import { StoreWrites } from '../src/pace/pace.store.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { startRun, tickRun } from '../src/runner.ts';

const ROOT = scratch('wf-run-controller-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '50', WF_VERIFY_REST: '1', WF_MAX_RUNS: undefined };
const FOLDER = path.join(ROOT, 'wf-at-rest');
fs.mkdirSync(FOLDER, { recursive: true });
fs.writeFileSync(path.join(FOLDER, 'work.md'), '---\nplace: git\nharness: codex\n---\nwork it\n');
const REPO = path.join(ROOT, 'repo');
fs.mkdirSync(REPO, { recursive: true });
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** What the engine's own pass reports when nothing is moved. */
const QUIET = { tasks: 0, actions: 0, running: {}, views: [] as unknown[], refused: [] as unknown[], unreadable: [], unobserved: [] };

/** A task the engine's pass reports admitted and not yet started: the move that holds the loop at its floor. */
const ADMITTED = { id: 'task-1', admission: 'admitted' };
/** The runtime's move for that task, refused: it can never start, so it holds nothing. */
const REFUSED = { taskId: 'task-1', reason: 'refused' };

/** The runs at rest a case plants before the controller runs: one filed and at work, and one waiting on it. */
const plantedRuns = async () => {
  stage.place().world.repository(REPO, {});
  const first = await stage.runPlaced(startRun({ brief: 'at rest', repo: REPO, workflowDir: FOLDER, isolate: false }));
  await stage.runPlaced(startRun({ brief: 'waits', repo: REPO, workflowDir: FOLDER, isolate: false, after: [first.id] }));
  await stage.runWith(
    Object.assign(stage.board().e, { tick: () => Effect.succeed(QUIET) as never, tallied: undefined }),
    tickRun({ repo: ROOT }),
  );
};

/**
 * The controller run on a steered clock in a store of its own, handed to `drive`: the clock, how many passes were made, and the hub the
 * store's writes are published to. `reports` is what the engine's passes report, one each pass, the last repeating.
 * @param t The test.
 * @param reports What each engine pass reports beside the quiet one, one each pass, the last repeating.
 * @param drive What the test does while the controller runs.
 */
const controlled = (
  t: Parameters<typeof until>[0],
  reports: readonly Partial<typeof QUIET>[],
  drive: (c: { clock: ReturnType<typeof steeredClock>; passes: () => number; publish: (name: string) => void }) => Promise<void>,
) => {
  const board = stage.board();
  let told = 0;
  const e = Object.assign(board.e, {
    tick: () => Effect.succeed({ ...QUIET, ...reports[Math.min(told++, reports.length - 1)] }) as never,
    tallied: undefined,
  });
  let passes = 0;
  const hub = Effect.runSync(PubSub.sliding<string>(16));
  const clock = steeredClock();
  return stage.runWith(
    e,
    Effect.gen(function* () {
      yield* Effect.forkChild(
        runController('4 seconds', { repo: ROOT }, Effect.void, () => Effect.sync(() => void passes++)).pipe(
          Effect.provide(clock.layer),
          Effect.provideService(StoreWrites, hub),
        ),
      );
      yield* Effect.promise(() =>
        drive({ clock, passes: () => passes, publish: (name) => void Effect.runSync(PubSub.publish(hub, name)) }),
      );
    }),
  );
};

test('a write of a run brings the next pass at the floor, before four seconds', WAITED, async (t) => {
  await controlled(t, [{}], async ({ clock, passes, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish('/registry/runs/a');
    await until(t, () => clock.asked.includes(1_000), 'the floor asked', { bell: clock.bell });
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'a pass at one second', { bell: clock.bell });
  });
});

test('a write of the status the controller alone writes wakes nothing', WAITED, async (t) => {
  await controlled(t, [{}], async ({ clock, passes, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish('/registry/runstatus/a');
    await clock.adjust(3_999);
    assert.deepEqual([passes(), clock.asked.includes(1_000)], [1, false]);
  });
});

test(
  'with no write, the timer alone brings the next pass at four seconds, a quiet pass waking nothing by its own writes',
  WAITED,
  async (t) => {
    await controlled(t, [{}], async ({ clock, passes }) => {
      await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
      await clock.adjust(3_999);
      assert.deepEqual([passes(), clock.asked.includes(1_000)], [1, false], 'a millisecond early, no pass');
      await clock.adjust(1);
      await until(t, () => passes() === 2, 'the second pass at four seconds', { bell: clock.bell });
    });
  },
);

test('a pass whose runtime acted is followed after the floor with nothing written, and a quiet one is not', WAITED, async (t) => {
  await controlled(t, [{ actions: 1 }, {}], async ({ clock, passes }) => {
    await until(t, () => passes() === 1 && clock.asked.includes(1_000), 'the floor asked after the pass that acted', { bell: clock.bell });
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'the second pass at one second', { bell: clock.bell });
    await until(t, () => clock.asked.at(-1) === 4_000, 'its rest the backstop', { bell: clock.bell });
    await clock.adjust(3_999);
    assert.equal(passes(), 2, 'the quiet pass is followed by the backstop alone');
  });
});

test(
  'a pass over runs at rest, one filed and one waiting on it, writes nothing and is followed by the backstop alone',
  WAITED,
  async (t) => {
    await plantedRuns();
    await controlled(t, [{}], async ({ clock, passes }) => {
      await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
      await clock.adjust(3_999);
      assert.deepEqual([passes(), clock.asked.includes(1_000)], [1, false], 'the pass over the runs woke nothing by its own writes');
      await clock.adjust(1);
      await until(t, () => passes() === 2, 'the second pass at four seconds', { bell: clock.bell });
    });
  },
);

test(
  'a task the runtime admitted and has not started is followed after the floor, one whose start it refused is not',
  WAITED,
  async (t) => {
    await controlled(t, [{ views: [ADMITTED] }, {}], async ({ clock, passes }) => {
      await until(t, () => passes() === 1 && clock.asked.includes(1_000), 'the floor asked after the admitted task', { bell: clock.bell });
      await clock.adjust(1_000);
      await until(t, () => passes() === 2, 'the second pass at one second', { bell: clock.bell });
    });
    await controlled(t, [{ views: [ADMITTED], refused: [REFUSED] }], async ({ clock, passes }) => {
      await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
      await clock.adjust(3_999);
      assert.deepEqual([passes(), clock.asked.includes(1_000)], [1, false], 'a refused start holds nothing at the floor');
    });
  },
);

test('a lease that fails before a pass ends the loop with its failure', async () => {
  const lost = await stage.runWith(
    stage.board().e,
    Effect.flip(runController('4 seconds', { repo: ROOT }, Effect.fail('lease lost'), () => Effect.void)),
  );
  assert.equal(lost, 'lease lost');
});
