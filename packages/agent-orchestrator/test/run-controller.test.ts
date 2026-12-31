/**
 * The run controller (`runController`), on a steered clock, over the engine's stand-in whose own tick reports nothing but what a case
 * plants: the first step reconciles every run the store marks open and runs the step across runs; a write that names a run brings that
 * run alone at the floor; a write that names none brings the step across runs alone; with nothing written, nothing is read before the
 * thirty-second backstop, which names every open run once; a filed task is admitted and started inside the step that filed it, and a
 * runtime still moving past that is ticked after the floor; a run held by another is reconciled when that run's status changes; a
 * condition's overdue time arms its run's timer; a step that fails with a refusal is tried again after a wait that doubles; and a lease
 * that fails ends the loop. Its hand-off law, `passMoved`, is proved by `contracts/pass-moved.contract.ts`; the wakes of a session's
 * end are `session-end.boundary.test.ts`'s.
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
import { RunDoor } from '../src/runs/runs.store.ts';
import { runController } from '../src/controller/run.verb.ts';
import type { TickOptions } from '../src/tick/tick.verb.ts';
import { Invalid } from '../src/refusal/refusal.ts';
import { ENGINE_MOVED, StoreWrites } from '../src/pace/pace.store.ts';
import { putPause } from '../src/pause/pause.store.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { startRun, tickRun } from '../src/runner.ts';
import { emptyRuns, plantMarker, rewriteRun, runRecord } from '../testing.ts';

const ROOT = scratch('wf-run-controller-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '50', WF_VERIFY_REST: '1', WF_MAX_RUNS: undefined };
const FOLDER = path.join(ROOT, 'wf-at-rest');
fs.mkdirSync(FOLDER, { recursive: true });
fs.writeFileSync(path.join(FOLDER, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(FOLDER, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');
const REPO = path.join(ROOT, 'repo');
fs.mkdirSync(REPO, { recursive: true });
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** What the engine's own pass reports when nothing is moved. */
const QUIET: { dueInMs?: number } & Record<string, unknown> = {
  tasks: 0,
  actions: 0,
  running: {},
  views: [] as unknown[],
  refused: [] as unknown[],
  unreadable: [],
  unobserved: [],
};

/** A task the engine's pass reports admitted and not yet started: the move that holds the loop at its floor. */
const ADMITTED = { id: 'task-1', admission: 'admitted', state: { attempts: [] } };
/** The runtime's move for that task, refused: it can never start, so it holds nothing. */
const REFUSED = { taskId: 'task-1', reason: 'refused' };

/** The runs at rest a case plants before the controller runs: one filed and at work, and one waiting on it; their ids. */
const plantedRuns = async () => {
  emptyRuns(ROOT);
  stage.place().world.repository(REPO, {});
  const first = await stage.runPlaced(startRun({ brief: 'at rest', repo: REPO, workflowDir: FOLDER }));
  const second = await stage.runPlaced(startRun({ brief: 'waits', repo: REPO, workflowDir: FOLDER, after: [first.id] }));
  await stage.runWith(
    Object.assign(stage.board().e, { tick: () => Effect.succeed(QUIET) as never, tallied: undefined }),
    tickRun({ repo: ROOT }),
  );
  return [first.id, second.id] as const;
};

/**
 * The controller run on a steered clock in a store of its own, handed to `drive`: the clock, how many passes were made, the hub the
 * store's writes are published to, the runs each pass was handed (those it read from the store, by id) and the briefs it read.
 * `reports` is what the engine's passes report, one each pass, the last repeating.
 * @param t The test.
 * @param reports What each engine pass reports beside the quiet one, one each pass, the last repeating.
 * @param drive What the test does while the controller runs.
 */
let unreadable: string | undefined;

const controlled = (
  t: Parameters<typeof until>[0],
  reports: readonly Partial<typeof QUIET>[],
  drive: (c: {
    clock: ReturnType<typeof steeredClock>;
    passes: () => number;
    ticks: () => number;
    seen: () => readonly (readonly string[])[];
    handed: () => readonly (readonly string[])[];
    found: () => readonly string[];
    publish: (name: string) => void;
  }) => Promise<void>,
  options: Omit<TickOptions, 'repo' | 'workingSet'> = {},
  tallied?: (program: Effect.Effect<unknown, unknown, unknown>) => Effect.Effect<unknown, unknown, unknown>,
) => {
  const board = stage.board();
  let told = 0;
  const e = Object.assign(board.e, {
    tick: () => Effect.sync(() => (ticks++, { ...QUIET, ...reports[Math.min(told++, reports.length - 1)] })) as never,
    tallied: tallied as never,
  });
  let passes = 0;
  const seen: string[][] = [];
  const handed: string[][] = [];
  const found: string[] = [];
  let read: string[] = [];
  const hub = Effect.runSync(PubSub.sliding<string>(16));
  let ticks = 0;
  const clock = steeredClock();
  return stage.runWith(
    e,
    Effect.gen(function* () {
      const real = yield* RunDoor;
      const door = {
        ...real,
        runs: {
          ...real.runs,
          stamp: (...args: Parameters<typeof real.runs.stamp>) =>
            Effect.tap(
              real.runs.stamp(...args),
              Effect.sync(() => void read.push(String(args[0]))),
            ),
          find: (...args: Parameters<typeof real.runs.find>) =>
            Effect.tap(
              String(args[0]) === unreadable
                ? Effect.fail(new Invalid({ message: 'the record does not read: nemia doctor' }))
                : real.runs.find(...args),
              (run) => Effect.sync(() => void (run !== undefined && found.push(run.brief))),
            ),
        },
      };
      yield* Effect.forkChild(
        runController({ repo: ROOT, ...options }, Effect.void, (pass) =>
          Effect.sync(() => {
            passes++;
            seen.push(pass.runs.map((a) => a.run.id));
            handed.push(read);
            read = [];
            clock.bell.ring();
          }),
        ).pipe(Effect.provide(clock.layer), Effect.provideService(StoreWrites, hub), Effect.provideService(RunDoor, door)),
      );
      yield* Effect.promise(() =>
        drive({
          clock,
          passes: () => passes,
          ticks: () => ticks,
          seen: () => seen,
          handed: () => handed,
          found: () => found,
          publish: (name) => void Effect.runSync(PubSub.publish(hub, name)),
        }),
      );
    }),
  );
};

test('a write that names a run brings that run alone at the floor, before the backstop', WAITED, async (t) => {
  const [first] = await plantedRuns();
  await controlled(t, [{}], async ({ clock, passes, seen, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish(`/registry/runs/${first}`);
    await until(t, () => clock.asked.includes(250), 'the floor asked', { bell: clock.bell });
    await clock.adjust(250);
    await until(t, () => passes() === 2, 'a pass at the floor', { bell: clock.bell });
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

test('a task filed or stopped outside a pass brings the engine’s own pass at the floor, reading no run', WAITED, async (t) => {
  await plantedRuns();
  await controlled(t, [{}], async ({ clock, passes, ticks, seen, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    const before = ticks();
    publish(ENGINE_MOVED);
    await clock.adjust(1_000);
    await until(t, () => passes() === 2, 'a pass at one second', { bell: clock.bell });
    assert.deepEqual([ticks() > before, seen()[1]], [true, []]);
  });
});

for (const [what, name] of [
  ['a Secret’s key set', '/secrets/default'],
  ['a factory’s changed rules numbered in the index', '/registry/definitions/acme/factory/acme'],
] as const)
  test(`${what} wakes every open run at the floor, not at the backstop`, WAITED, async (t) => {
    const planted = await plantedRuns();
    await controlled(t, [{}], async ({ clock, passes, seen, publish }) => {
      await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
      publish(name);
      await clock.adjust(1_000);
      await until(t, () => passes() === 2, 'a pass at one second', { bell: clock.bell });
      assert.deepEqual([...(seen()[1] ?? [])].sort(), [...planted].sort());
    });
  });

test('a write of the status the controller alone writes wakes nothing', WAITED, async (t) => {
  emptyRuns(ROOT);
  await controlled(t, [{}], async ({ clock, passes, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    publish('/registry/runstatus/a');
    await clock.adjust(29_000);
    assert.equal(passes(), 1);
  });
});

test(
  'with nothing written, no pass is made for twenty-nine seconds, and the backstop at thirty hands every open run to one pass',
  WAITED,
  async (t) => {
    const planted = await plantedRuns();
    await controlled(t, [{}], async ({ clock, passes, handed }) => {
      await until(t, () => passes() >= 1 && clock.asked.includes(250), 'the first pass done, its floor asked', { bell: clock.bell });
      const before = passes();
      await clock.adjust(29_000);
      assert.equal(passes(), before, 'nothing written, nothing unsettled: no pass before the backstop');
      await clock.adjust(1_000);
      await until(
        t,
        () => passes() > before,
        () => `the backstop makes a pass: ${JSON.stringify(handed().slice(before))}`,
        { bell: clock.bell },
      );
      assert.equal(passes(), before + 1, 'the backstop is one pass');
      const ids = handed()[before] ?? [];
      assert.ok(
        planted.every((id) => ids.includes(id)),
        'that one pass is handed both open runs',
      );
    });
  },
);

test('a record changed with no write announced is read at the backstop and not before', WAITED, async (t) => {
  const [first] = await plantedRuns();
  await controlled(t, [{}], async ({ clock, passes, found }) => {
    await until(t, () => passes() >= 1 && clock.asked.includes(250), 'the first pass done, its floor asked', { bell: clock.bell });
    const before = passes();
    assert.ok(rewriteRun(ROOT, { ...runRecord(ROOT, first), brief: 'changed behind the hub' }), 'the record is written over');
    await clock.adjust(29_000);
    assert.equal(passes(), before, 'no pass at twenty-nine seconds');
    assert.ok(!found().includes('changed behind the hub'), 'the change is not read before the backstop');
    await clock.adjust(1_000);
    await until(t, () => found().includes('changed behind the hub'), 'the backstop reads the changed record', { bell: clock.bell });
  });
});

test('a run whose record does not read is tried again alone, and the runs batched with it are reconciled', WAITED, async (t) => {
  emptyRuns(ROOT);
  stage.place().world.repository(REPO, {});
  const broken = (await stage.runPlaced(startRun({ brief: 'unreadable', repo: REPO, workflowDir: FOLDER }))).id;
  await stage.runPlaced(startRun({ brief: 'readable', repo: REPO, workflowDir: FOLDER }));
  unreadable = broken;
  try {
    await controlled(t, [{}], async ({ clock, passes, handed }) => {
      await until(t, () => passes() >= 1 && clock.asked.includes(1_000), 'a pass for the runs beside it, the failing one waiting', {
        bell: clock.bell,
      });
      const before = passes();
      unreadable = undefined;
      await clock.adjust(1_000);
      await until(t, () => handed().slice(before).flat().includes(broken), 'the failing run, read again after its wait', {
        bell: clock.bell,
      });
    });
  } finally {
    unreadable = undefined;
  }
});

test('with no run and nothing unsettled, the loop reads nothing between backstops', WAITED, async (t) => {
  emptyRuns(ROOT);
  await controlled(t, [{}], async ({ clock, passes }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
    await clock.adjust(29_999);
    assert.equal(passes(), 1, 'a millisecond before the backstop, no pass');
    await clock.adjust(1);
    await until(t, () => passes() === 2, 'the backstop pass', { bell: clock.bell });
  });
});

test('a task filed, admitted and started is one step: the step ticks the runtime again, and a quiet tick ends it', WAITED, async (t) => {
  await controlled(t, [{ views: [ADMITTED] }, { actions: 1 }, {}], async ({ clock, passes, ticks }) => {
    await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first step done', { bell: clock.bell });
    assert.equal(ticks(), 3, 'the step ticked once, then twice more while the runtime moved');
    await clock.adjust(28_000);
    assert.equal(passes(), 1, 'no second step: nothing waits on the floor');
  });
});

test(
  'a runtime still moving after the step’s ticks is ticked again after the floor, and one whose start was refused is not',
  WAITED,
  async (t) => {
    await controlled(t, [{ actions: 1 }], async ({ clock, passes, ticks }) => {
      await until(t, () => passes() === 1 && clock.asked.includes(250), 'the floor asked after a step that left the runtime moving', {
        bell: clock.bell,
      });
      assert.equal(ticks(), 3, 'the step ticked the runtime no more than its bound');
      await clock.adjust(250);
      await until(t, () => passes() === 2, 'the second step at the floor', { bell: clock.bell });
    });
    await controlled(t, [{ views: [ADMITTED], refused: [REFUSED] }], async ({ clock, passes, ticks }) => {
      await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first pass done', { bell: clock.bell });
      await clock.adjust(3_999);
      assert.equal(passes(), 1, 'a refused start holds nothing at the floor');
      assert.equal(ticks(), 1, 'and is no reason to tick again');
    });
  },
);

test('a run held by another is reconciled as soon as that run’s status changes, not at the backstop', WAITED, async (t) => {
  const [first, second] = await plantedRuns();
  plantMarker(ROOT, first, 'hold', `${JSON.stringify({ at: new Date().toISOString(), until: [second] })}\n`);
  await controlled(t, [{}], async ({ clock, passes, handed, publish }) => {
    await until(t, () => passes() === 1 && clock.asked.includes(250), 'the first pass done', { bell: clock.bell });
    const before = passes();
    assert.ok(rewriteRun(ROOT, { ...runRecord(ROOT, second), cancelledAt: new Date().toISOString() }), 'the run it waits on is called off');
    publish(`/registry/runs/${second}`);
    await clock.adjust(250);
    await until(t, () => passes() > before, 'the step that reads the run called off', { bell: clock.bell });
    await until(t, () => clock.asked.filter((ms) => ms === 250).length >= 2, 'the floor asked again', { bell: clock.bell });
    await clock.adjust(250);
    await until(
      t,
      () => handed().slice(before).flat().includes(first),
      () => `the held run read after the run it waits on changed: ${JSON.stringify({ first, second, passes: passes(), handed: handed() })}`,
      {
        bell: clock.bell,
      },
    );
    assert.ok(passes() > before);
  });
});

test(
  'a pause’s timeout arms the store step’s timer: the step across runs is made at that instant on the clock, and not before',
  WAITED,
  async (t) => {
    emptyRuns(ROOT);
    fs.rmSync(path.join(ROOT, 'cordon'), { force: true });
    putPause(ROOT, { by: 'ann' }, new Date(0), 3_000);
    try {
      await controlled(t, [{}], async ({ clock, passes }) => {
        await until(t, () => passes() === 1 && clock.asked.length > 0, 'the first step done, the pause read', { bell: clock.bell });
        await clock.adjust(2_999);
        assert.equal(passes(), 1, 'a millisecond before the pause ends, no step');
        await clock.adjust(1);
        await until(t, () => passes() === 2, 'a step as the pause ends', { bell: clock.bell });
      });
    } finally {
      fs.rmSync(path.join(ROOT, 'cordon'), { force: true });
    }
  },
);

test(
  'the runtime’s own next move arms the engine’s timer: it is ticked at that instant on the clock, and not before',
  WAITED,
  async (t) => {
    emptyRuns(ROOT);
    await controlled(t, [{ dueInMs: 5_000 }, {}], async ({ clock, passes, ticks }) => {
      await until(t, () => passes() === 1 && clock.asked.includes(250), 'the first step done, the timer armed', {
        bell: clock.bell,
      });
      assert.equal(ticks(), 1);
      await clock.adjust(4_999);
      assert.equal(passes(), 1, 'a millisecond before its instant, no step');
      await clock.adjust(1);
      await until(t, () => passes() === 2, 'the step at its instant', { bell: clock.bell });
      assert.equal(ticks(), 2, 'which ticked the runtime');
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
    Effect.flip(runController({ repo: ROOT }, Effect.fail('lease lost'), () => Effect.void)),
  );
  assert.equal(lost, 'lease lost');
});
