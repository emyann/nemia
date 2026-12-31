/**
 * What a start of the run controller reads of the store, counted at the Run door: with finished runs whose open flags are closed beside
 * one open run, the start (`opened()`, then the first reconcile round and the step across runs) reads no run of the finished ones by
 * its id and lists none (`list`, `stamps`, `ids`), and reads the open run. A planted listing read shows the count sees one.
 *
 * And a start as a board reads it: finished runs started from cards, their statuses recorded, then the controller's first pass, the
 * readiness read, the runs list and the cards list under the same count read no finished run and list none whole; the key-only
 * listings (`stamps`, `ids`) are the only reads of every run, and each card reads the phase its run was recorded in. The engine's own
 * tick stays stubbed: its reads of settled tasks' journals are the measure's `journal` class.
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
import { cardList } from '../src/object/card.verb.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { readinessOf } from '../src/needs/readiness.verb.ts';
import { diskOnce, freshDiskMemory } from '../src/disk/disk.verb.ts';
import { runStatusesHeld } from '../src/run-status/run-status.store.ts';
import { runStatusesPassed } from '../src/run-status/run-status.verb.ts';
import { howOf } from '../src/summary/how.verb.ts';
import { plantCard } from '../testing.ts';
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
fs.writeFileSync(path.join(FOLDER, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');
const REPO = path.join(ROOT, 'repo');
fs.mkdirSync(REPO, { recursive: true });
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** What the engine's own pass reports when nothing is moved. */
const QUIET = { tasks: 0, actions: 0, running: {}, views: [] as unknown[], refused: [] as unknown[], unreadable: [], unobserved: [] };

/**
 * The door's key-only listings: they read one row of the keyspace for each run (`claims`: for each card claim; `refs`: a run's columns;
 * `holders`: a task's too), and no record, which bar 7 counts apart as `keys`.
 */
const KEY_ONLY: ReadonlySet<string> = new Set(['stamps', 'holders', 'ids', 'claims', 'refs']);

/**
 * The other calls that name no run: the controller's `opened` and `settle` (open flags, which finished runs have closed), and
 * `fromCards`, which finds by their claims the runs of the cards another card waits on, and no others; and `unsaved`, a count over the rows
 * whose teardown is not done.
 */
const BOUNDED: ReadonlySet<string> = new Set(['opened', 'settle', 'fromCards', 'unsaved']);

/** The door's methods that read every run the store holds, and so name no run. */
const LISTINGS: ReadonlySet<string> = new Set(['page', 'refs', 'stamps', 'ids']);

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
  products: {
    ...real.products,
    holders: () => {
      calls.push({ method: 'holders', id: undefined });
      return real.products.holders();
    },
  },
});

/**
 * Six runs whose marks are closed beside one open run, and the id of each; where `cards`, each of the six was started from a card of its
 * own, filed in the inbox, and its status recorded before its marks close.
 * @param cards Whether the finished runs are started from cards.
 */
const planted = async (cards = false) => {
  emptyRuns(ROOT);
  stage.place().world.repository(REPO, {});
  const finished: string[] = [];
  for (let n = 0; n < 6; n++) {
    const card = `card-${n}`;
    if (cards) plantCard(ROOT, card, '---\nworkflow: work\n---\nA card.\n');
    finished.push(
      (
        await stage.runPlaced(
          startRun({
            brief: `closed run ${n}`,
            repo: REPO,
            workflowDir: FOLDER,
            isolate: false,
            ...(cards ? { from: { inbox: card } } : {}),
          }),
        )
      ).id,
    );
  }
  if (cards) plantCard(ROOT, 'waits-a1b2', '---\nworkflow: work\nafter: [card-0]\n---\nA card that waits.\n');
  const open = (await stage.runPlaced(startRun({ brief: 'open run', repo: REPO, workflowDir: FOLDER, isolate: false }))).id;
  if (cards)
    await stage.runWith(
      stage.board().e,
      Effect.gen(function* () {
        yield* runStatusesPassed(stage.board().e);
      }),
    );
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
        runController({ repo: ROOT }, Effect.void, () => Effect.sync(() => void passes++)).pipe(
          Effect.provide(clock.layer),
          Effect.provideService(StoreWrites, hub),
          Effect.provideService(RunDoor, door),
        ),
      );
      yield* Effect.promise(() => until(t, () => passes >= 1 && clock.asked.includes(250), 'the first pass done', { bell: clock.bell }));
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

test(
  "a start as a board reads it lists no run and reads no finished run, and each card reads its run's recorded phase",
  WAITED,
  async (t) => {
    const { finished } = await planted(true);
    const calls: Call[] = [];
    const board = stage.board();
    const e = Object.assign(board.e, { tick: () => Effect.succeed(QUIET) as never, tallied: undefined });
    const clock = steeredClock();
    const hub = Effect.runSync(PubSub.sliding<string>(16));
    let passes = 0;
    const { cards, recorded } = await stage.runWith(
      e,
      Effect.gen(function* () {
        const door = counted(yield* RunDoor, calls) as typeof RunDoor.Service;
        yield* Effect.forkChild(
          runController({ repo: ROOT }, Effect.void, () => Effect.sync(() => void passes++)).pipe(
            Effect.provide(clock.layer),
            Effect.provideService(StoreWrites, hub),
            Effect.provideService(RunDoor, door),
          ),
        );
        yield* Effect.promise(() => until(t, () => passes >= 1 && clock.asked.includes(250), 'the first pass done', { bell: clock.bell }));
        const recorded = new Map([...(yield* runStatusesHeld()).entries()].map(([id, held]) => [id, held.record.status.phase]));
        const read = Effect.gen(function* () {
          yield* readinessOf();
          yield* diskOnce([], freshDiskMemory());
          yield* runList({});
          return yield* cardList(e, yield* howOf(), {});
        });
        const cards = yield* read.pipe(Effect.provideService(RunDoor, door));
        return { cards: cards.items.map((card) => [card.metadata.name, card.status.state]), recorded };
      }),
    );
    assert.deepEqual(
      calls.filter((c) => c.method === 'page').map((c) => c.method),
      [],
      'no read lists every run whole',
    );
    assert.deepEqual(
      calls.filter((c) => c.id !== undefined && finished.includes(c.id) && c.id !== finished[0]).map((c) => c.method),
      [],
      'no finished run is read by its id but the one a waiting card waits on',
    );
    assert.deepEqual(
      [...new Set(calls.filter((c) => c.id === undefined).map((c) => c.method))].filter(
        (method) => !KEY_ONLY.has(method) && !BOUNDED.has(method),
      ),
      [],
      'the reads that name no run are the key-only listings, which bar 7 counts apart as key rows, and the bounded ones',
    );
    assert.ok(
      calls.some((c) => c.method === 'holders') && calls.some((c) => c.method === 'ids'),
      'and the disk sweep and readiness did run, each listing the keys once',
    );
    assert.deepEqual(
      cards.map(([name]) => name).sort(),
      [...finished.map((_, n) => `card-${n}`), 'waits-a1b2'],
      'every started card is listed, and the one that waits',
    );
    assert.deepEqual(
      cards.filter(([name]) => name !== 'waits-a1b2').map(([name, state]) => [name, state]),
      finished.map((id, n) => [`card-${n}`, recorded.get(id)]),
      'each card reads the phase its run was recorded in',
    );
    assert.equal(cards.find(([name]) => name === 'waits-a1b2')?.[1], 'filed', 'the card that waits is not started');
  },
);

test('the count sees a listing read and a read of a finished run', async () => {
  const { finished } = await planted();
  const calls: Call[] = [];
  await stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      const door = counted(yield* RunDoor, calls) as typeof RunDoor.Service;
      yield* door.runs.page({});
      yield* door.runs.find(RunId.read(finished[0] ?? ''));
    }),
  );
  assert.ok(calls.some((c) => LISTINGS.has(c.method)));
  assert.ok(calls.some((c) => c.id !== undefined && finished.includes(c.id)));
});
