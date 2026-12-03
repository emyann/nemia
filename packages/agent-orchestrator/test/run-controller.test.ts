/**
 * The run controller's pace (`runController`), on a steered clock, over the engine's stand-in whose own pass reports nothing but what a
 * case plants: a write of any key but the status the controller alone writes brings the next pass at the floor, before its four seconds;
 * a status write brings none; with no write, and a quiet pass whose own writes wake nothing, the timer alone brings the next pass at four
 * seconds; a pass whose runtime acted is followed at once, after the floor; and a lease that fails ends the loop. Its hand-off law,
 * `passMoved`, is proved by `contracts/pass-moved.contract.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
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

const ROOT = scratch('wf-run-controller-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '50', WF_VERIFY_REST: '1', WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** What the engine's own pass reports when nothing is moved. */
const QUIET = { tasks: 0, actions: 0, running: {}, views: [], refused: [], unreadable: [], unobserved: [] };

/**
 * The controller run on a steered clock in a store of its own, handed to `drive`: the clock, how many passes were made, and the hub the
 * store's writes are published to. `acted` is how many actions the engine's passes report, one number each pass, the last repeating.
 * @param t The test.
 * @param acted What each engine pass reports as its actions.
 * @param drive What the test does while the controller runs.
 */
const controlled = (
  t: Parameters<typeof until>[0],
  acted: readonly number[],
  drive: (c: { clock: ReturnType<typeof steeredClock>; passes: () => number; publish: (name: string) => void }) => Promise<void>,
) => {
  const board = stage.board();
  let told = 0;
  const e = Object.assign(board.e, {
    tick: () => Effect.succeed({ ...QUIET, actions: acted[Math.min(told++, acted.length - 1)] ?? 0 }),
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
  await controlled(t, [0], async ({ clock, passes, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish('/registry/runs/a');
    await until(t, () => clock.asked.includes(1_000), 'the floor asked', { bell: clock.bell });
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'a pass at one second', { bell: clock.bell });
  });
});

test('a write of the status the controller alone writes wakes nothing', WAITED, async (t) => {
  await controlled(t, [0], async ({ clock, passes, publish }) => {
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
    await controlled(t, [0], async ({ clock, passes }) => {
      await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
      await clock.adjust(3_999);
      assert.deepEqual([passes(), clock.asked.includes(1_000)], [1, false], 'a millisecond early, no pass');
      await clock.adjust(1);
      await until(t, () => passes() === 2, 'the second pass at four seconds', { bell: clock.bell });
    });
  },
);

test('a pass whose runtime acted is followed after the floor with nothing written, and a quiet one is not', WAITED, async (t) => {
  await controlled(t, [1, 0], async ({ clock, passes }) => {
    await until(t, () => passes() === 1 && clock.asked.includes(1_000), 'the floor asked after the pass that acted', { bell: clock.bell });
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'the second pass at one second', { bell: clock.bell });
    await until(t, () => clock.asked.at(-1) === 4_000, 'its rest the backstop', { bell: clock.bell });
    await clock.adjust(3_999);
    assert.equal(passes(), 2, 'the quiet pass is followed by the backstop alone');
  });
});

test('a lease that fails before a pass ends the loop with its failure', async () => {
  const lost = await stage.runWith(
    stage.board().e,
    Effect.flip(runController('4 seconds', { repo: ROOT }, Effect.fail('lease lost'), () => Effect.void)),
  );
  assert.equal(lost, 'lease lost');
});
