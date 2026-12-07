/**
 * What a start of the run controller reads of the store, counted at the Run door: with finished runs whose open marks are closed beside
 * one open run, the start (`opened()`, then the first reconcile round and the step across runs) reads no run of the finished ones by
 * its id and lists none (`list`, `stamps`, `ids`), and reads the open run. A planted listing read shows the count sees one.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`; `WF_VERIFY_REST` is off, since its check lists every run by design.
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
import { RunId } from '../src/record/record.model.ts';
import { StoreWrites } from '../src/pace/pace.store.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { startRun } from '../src/runner.ts';
import { emptyRuns } from '../testing.ts';

const ROOT = scratch('wf-working-set-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '50', WF_VERIFY_REST: undefined, WF_MAX_RUNS: undefined };
const FOLDER = path.join(ROOT, 'wf-at-rest');
fs.mkdirSync(FOLDER, { recursive: true });
fs.writeFileSync(path.join(FOLDER, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(FOLDER, 'work.md'), '---\nplace: git\nharness: codex\n---\nwork it\n');
const REPO = path.join(ROOT, 'repo');
fs.mkdirSync(REPO, { recursive: true });
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** What the engine's own pass reports when nothing is moved. */
const QUIET = { tasks: 0, actions: 0, running: {}, views: [] as unknown[], refused: [] as unknown[], unreadable: [], unobserved: [] };

/** The door's methods that read every run the store holds, and so name no run. */
const LISTINGS: ReadonlySet<string> = new Set(['list', 'stamps', 'ids']);

/** What one call of the Run door was: its method, and the run it named where its first argument is an id. */
type Call = { method: string; id: string | undefined };

/**
 * The Run door with each method counted into `calls`.
 * @param real The door to count.
 * @param calls Where each call is written.
 */
const counted = (real: typeof RunDoor.Service, calls: Call[]) => ({
  ...real,
  runs: Object.fromEntries(
    Object.entries(real.runs).map(([method, call]) => [
      method,
      (...args: unknown[]) => {
        calls.push({ method, id: typeof args[0] === 'string' ? args[0] : undefined });
        return (call as (...a: unknown[]) => unknown)(...args);
      },
    ]),
  ) as typeof real.runs,
});

/** Six runs whose marks are closed beside one open run, and the id of each. */
const planted = async () => {
  emptyRuns(ROOT);
  stage.place().world.repository(REPO, {});
  const finished: string[] = [];
  for (let n = 0; n < 6; n++)
    finished.push((await stage.runPlaced(startRun({ brief: `closed run ${n}`, repo: REPO, workflowDir: FOLDER, isolate: false }))).id);
  const open = (await stage.runPlaced(startRun({ brief: 'open run', repo: REPO, workflowDir: FOLDER, isolate: false }))).id;
  await stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      const door = (yield* RunDoor).runs;
      yield* door.opened();
      for (const id of finished) {
        const stamp = yield* door.stamp(RunId.read(id));
        if (stamp !== undefined) yield* door.close(RunId.read(id), stamp);
      }
    }),
  );
  return { finished, open };
};

test('a start reads the open run and no finished one, and lists no run', WAITED, async (t) => {
  const { finished, open } = await planted();
  const calls: Call[] = [];
  const board = stage.board();
  const e = Object.assign(board.e, { tick: () => Effect.succeed(QUIET) as never, tallied: undefined });
  const clock = steeredClock();
  const hub = Effect.runSync(PubSub.sliding<string>(16));
  let passes = 0;
  await stage.runWith(
    e,
    Effect.gen(function* () {
      const door = counted(yield* RunDoor, calls) as typeof RunDoor.Service;
      yield* Effect.forkChild(
        runController('4 seconds', { repo: ROOT }, Effect.void, () => Effect.sync(() => void passes++)).pipe(
          Effect.provide(clock.layer),
          Effect.provideService(StoreWrites, hub),
          Effect.provideService(RunDoor, door),
        ),
      );
      yield* Effect.promise(() => until(t, () => passes >= 1 && clock.asked.includes(1_000), 'the first pass done', { bell: clock.bell }));
    }),
  );
  assert.ok(
    calls.some((c) => c.id === open),
    'the open run is read by its id',
  );
  assert.deepEqual(
    calls.filter((c) => c.id !== undefined && finished.includes(c.id)).map((c) => c.method),
    [],
    'no finished run is read by its id',
  );
  assert.deepEqual(
    calls.filter((c) => LISTINGS.has(c.method)).map((c) => c.method),
    [],
    'no read lists every run',
  );
});

test('the count sees a listing read and a read of a finished run', async () => {
  const { finished } = await planted();
  const calls: Call[] = [];
  await stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      const door = counted(yield* RunDoor, calls) as typeof RunDoor.Service;
      yield* door.runs.list();
      yield* door.runs.find(RunId.read(finished[0] ?? ''));
    }),
  );
  assert.ok(calls.some((c) => LISTINGS.has(c.method)));
  assert.ok(calls.some((c) => c.id !== undefined && finished.includes(c.id)));
});
