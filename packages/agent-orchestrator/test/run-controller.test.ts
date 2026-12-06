/**
 * The run controller (`runController`), on a steered clock, over the engine's stand-in whose own tick reports nothing but what a case
 * plants: the first step reconciles every run the store marks open and runs the step across runs; a write that names a run brings that
 * run alone at the floor; a write that names none brings the step across runs alone; with nothing written and nothing unsettled, nothing
 * is read before the thirty-second backstop, which names every open run once; a tick whose runtime acted is followed after the floor, and a
 * step that fails with a refusal is tried again after a wait that doubles; and a lease that fails ends the loop. Its hand-off law,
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
import type { TickOptions } from '../src/tick/tick.verb.ts';
import { Invalid } from '../src/refusal/refusal.ts';
import { StoreWrites } from '../src/pace/pace.store.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { startRun, tickRun } from '../src/runner.ts';
import { emptyRuns } from '../testing.ts';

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

/** The runs at rest a case plants before the controller runs: one filed and at work, and one waiting on it; their ids. */
const plantedRuns = async () => {
  emptyRuns(ROOT);
  stage.place().world.repository(REPO, {});
  const first = await stage.runPlaced(startRun({ brief: 'at rest', repo: REPO, workflowDir: FOLDER, isolate: false }));
  const second = await stage.runPlaced(startRun({ brief: 'waits', repo: REPO, workflowDir: FOLDER, isolate: false, after: [first.id] }));
  await stage.runWith(
    Object.assign(stage.board().e, { tick: () => Effect.succeed(QUIET) as never, tallied: undefined }),
    tickRun({ repo: ROOT }),
  );
  return [first.id, second.id] as const;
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
  drive: (c: {
    clock: ReturnType<typeof steeredClock>;
    passes: () => number;
    seen: () => readonly (readonly string[])[];
    publish: (name: string) => void;
  }) => Promise<void>,
  options: Omit<TickOptions, 'repo' | 'workingSet'> = {},
  tallied?: (program: Effect.Effect<unknown, unknown, unknown>) => Effect.Effect<unknown, unknown, unknown>,
) => {
  const board = stage.board();
  let told = 0;
  const e = Object.assign(board.e, {
    tick: () => Effect.succeed({ ...QUIET, ...reports[Math.min(told++, reports.length - 1)] }) as never,
    tallied: tallied as never,
  });
  let passes = 0;
  const seen: string[][] = [];
  const hub = Effect.runSync(PubSub.sliding<string>(16));
  const clock = steeredClock();
  return stage.runWith(
    e,
    Effect.gen(function* () {
      yield* Effect.forkChild(
        runController('4 seconds', { repo: ROOT, ...options }, Effect.void, (pass) =>
          Effect.sync(() => {
            passes++;
            seen.push(pass.runs.map((a) => a.run.id));
          }),
        ).pipe(Effect.provide(clock.layer), Effect.provideService(StoreWrites, hub)),
      );
      yield* Effect.promise(() =>
        drive({ clock, passes: () => passes, seen: () => seen, publish: (name) => void Effect.runSync(PubSub.publish(hub, name)) }),
      );
    }),
  );
};

test('a write that names a run brings that run alone at the floor, before the backstop', WAITED, async (t) => {
  const [first] = await plantedRuns();
  await controlled(t, [{}], async ({ clock, passes, seen, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish(`/registry/runs/${first}`);
    await until(t, () => clock.asked.includes(1_000), 'the floor asked', { bell: clock.bell });
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'a pass at one second', { bell: clock.bell });
    assert.deepEqual(seen()[1], [first], 'the run the write names is reconciled, and no other');
  });
});

test('a write that names no run brings the step across runs alone, reconciling none at rest', WAITED, async (t) => {
  const [, second] = await plantedRuns();
  await controlled(t, [{}], async ({ clock, passes, seen, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish('/registry/cards/a-card');
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'a pass at one second', { bell: clock.bell });
    assert.deepEqual(seen()[1], [second], 'only the run waiting on another, which the step across runs judges, is read');
  });
});

test('a write of the status the controller alone writes wakes nothing', WAITED, async (t) => {
  await controlled(t, [{}], async ({ clock, passes, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish('/registry/runstatus/a');
    await clock.adjust(29_000);
    assert.equal(passes(), 1);
  });
});

test(
  'with nothing written, nothing is read for twenty-nine seconds, and the backstop at thirty names every open run once',
  WAITED,
  async (t) => {
    const planted = await plantedRuns();
    await controlled(t, [{}], async ({ clock, passes, seen }) => {
      await until(t, () => passes() >= 1 && clock.asked.includes(1_000), 'the first pass done, its floor asked', { bell: clock.bell });
      assert.deepEqual([...(seen()[0] ?? [])].sort(), [...planted].sort(), 'the first pass reconciles every open run');
      const before = seen().length;
      await clock.adjust(29_000);
      const clocked = seen().slice(before).flat();
      assert.ok(
        clocked.every((id) => id === planted[0] || id === planted[1]),
        'only runs a clock keeps from rest are looked at before the backstop',
      );
      await clock.adjust(1_000);
      const named = () =>
        seen()
          .slice(before)
          .some((ids) => planted.every((id) => ids.includes(id)));
      let moved = 0;
      await until(
        t,
        async () => {
          if (named()) return true;
          if (moved++ < 3) await clock.adjust(1_000);
          return named();
        },
        () =>
          `the backstop names both runs: passes named ${JSON.stringify(seen().slice(before))}, the clock was asked ${JSON.stringify(clock.asked)} and woke ${JSON.stringify(clock.woken)}`,
        { bell: clock.bell, everyMs: 50 },
      );
    });
  },
);

test('with no run and nothing unsettled, the loop reads nothing between backstops', WAITED, async (t) => {
  await controlled(t, [{}], async ({ clock, passes }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    await clock.adjust(29_999);
    assert.equal(passes(), 1, 'a millisecond before the backstop, no pass');
    await clock.adjust(1);
    await until(t, () => passes() === 2, 'the backstop pass', { bell: clock.bell });
  });
});

test('a pass whose runtime acted is followed after the floor with nothing written, and a quiet one is not', WAITED, async (t) => {
  await controlled(t, [{ actions: 1 }, {}], async ({ clock, passes }) => {
    await until(t, () => passes() === 1 && clock.asked.includes(1_000), 'the floor asked after the pass that acted', { bell: clock.bell });
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'the second pass at one second', { bell: clock.bell });
    await clock.adjust(28_000);
    assert.equal(passes(), 2, 'the quiet pass is followed by the backstop alone');
  });
});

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
      assert.equal(passes(), 1, 'a refused start holds nothing at the floor');
    });
  },
);

test(
  'a step that fails with a refusal is tried again after a wait that doubles, the keys held until then, and no pass is reported',
  WAITED,
  async (t) => {
    let broken = true;
    await controlled(
      t,
      [{}],
      async ({ clock, passes }) => {
        await until(t, () => clock.asked.includes(1_000), 'the first retry asked after one second', { bell: clock.bell });
        await clock.adjust(1_000);
        await until(t, () => clock.asked.includes(2_000), 'the second retry asked after two seconds', { bell: clock.bell });
        assert.equal(passes(), 0, 'a step that failed is no pass');
        broken = false;
        await clock.adjust(2_000);
        await until(t, () => passes() === 1, 'the step that reads again is a pass', { bell: clock.bell });
      },
      {},
      (program) => (broken ? Effect.fail(new Invalid({ message: 'the tally broke: read it with nemia doctor' })) : program),
    );
  },
);

test('a lease that fails before a pass ends the loop with its failure', async () => {
  const lost = await stage.runWith(
    stage.board().e,
    Effect.flip(runController('4 seconds', { repo: ROOT }, Effect.fail('lease lost'), () => Effect.void)),
  );
  assert.equal(lost, 'lease lost');
});
