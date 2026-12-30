/**
 * The api's layer (layer.ts, `appOf` and `liveOf` in app.ts): every route, a mounted router's among them, reads the services of the app it
 * was asked through, so an app built over a layer of a test's own answers from that layer and the process's app is untouched.
 */
import { seatPerson } from './harness.ts';
import { passing } from './passed.ts';
import { describe, onTestFinished, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { scratch } from 'test-kit/scratch';
import { listedIn } from './definitions.ts';
import { app, appOf, liveOf, runtime } from '../src/app.ts';
import { ReadMemo } from '../src/layer.ts';
import { Engine, StoreRoot } from '../src/store.ts';
import { engine, Informer, StepBringer } from 'agent-orchestrator';
import { dropRun, dropRunStatus, keepSteps, plantRun } from 'agent-orchestrator/testing';
import { root } from './harness.ts';

/** The board's list of the runs not finished: the RunList asked by state, which reads the tasks. */
const OPEN = '/api/runs?fieldSelector=status.state!%3Dfinished';

/** The names of the workflows `GET /api/namespaces/default/workflows?origin=user` lists as yours, through `on`. */
const yoursOn = async (on: typeof app) =>
  (await listedIn<{ from: string; name: string }>(on, 'workflows', 'origin=user')).filter((w) => w.from === 'user').map((w) => w.name);

test("the app's passes can ask what brings a step: a factory with no add-on answers none, and not that it could not be read", async () => {
  const brought = Effect.flatMap(StepBringer, (ask) => ask(undefined, 'build', 'implement'));
  assert.equal(await runtime.runPromise(brought), 'none');
});

describe("appOf: a mounted router reads the engine and the store's root of the app it was asked through, and an app keeps its reads of its own", () => {
  test("a mounted router's route reads the engine of the app it was asked through", async () => {
    const live = engine(process.env);
    let lists = 0;
    const counted: typeof live = {
      ...live,
      list: (...args) => {
        lists++;
        return live.list(...args);
      },
    };
    const id = 'r-layer-engine';
    plantRun(
      root,
      id,
      JSON.stringify({
        id,
        repo: '/code/app',
        workspace: '/code/app',
        baseRef: 'abc123',
        branch: 'main',
        isolate: true,
        brief: 'Be listed',
        workflowDir: path.join(root, 'no-such-workflow'),
        createdAt: '2026-11-02T06:00:00.000Z',
        stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', harness: 'claude' }]),
        steps: { implement: { taskId: `t-${id}` } },
      }),
    );
    onTestFinished(() => {
      dropRun(root, id);
      dropRunStatus(root, id);
    });
    const { app: served, runtime: ownRuntime } = appOf(Layer.merge(liveOf(), Layer.succeed(Engine)(counted)));
    const own = passing(served, ownRuntime);
    assert.equal((await own.request(OPEN)).status, 200);
    assert.ok(lists > 0, "the pass before the list judged the run through the layer's engine");
    const before = lists;
    assert.equal((await app.request(OPEN)).status, 200);
    assert.equal(lists, before, "the process's app reads through an engine of its own");
  });
  test("a mounted router's route reads the store's root of the app it was asked through", async () => {
    const home = scratch('nemia-api-layer-home-');
    seatPerson(home);
    fs.mkdirSync(path.join(home, 'workflows', 'elsewhere'), { recursive: true });
    fs.writeFileSync(
      path.join(home, 'workflows', 'elsewhere', 'plan.md'),
      '---\nkind: step\nplace: git\nharness: codex\n---\nWrite PLAN.md.\n',
    );
    const { app: own } = appOf(Layer.merge(liveOf(), Layer.succeed(StoreRoot)(home)));
    assert.deepEqual(await yoursOn(own), ['elsewhere'], "yours, read under the layer's root");
    assert.deepEqual(await yoursOn(app), [], "the process's app reads yours under WF_ROOT, which has none");
  });
  test('an app keeps what its reads keep of its own: one over another engine starts with none', async () => {
    const memoOf = (on: typeof runtime) => on.runPromise(ReadMemo.useSync((memo) => memo));
    assert.equal((await app.request(OPEN)).status, 200);
    const theProcess = await memoOf(runtime);
    const { app: own, runtime: ownRuntime } = appOf(Layer.merge(liveOf(), Layer.succeed(Engine)(engine(process.env))));
    const mine = await memoOf(ownRuntime);
    assert.notEqual(mine, theProcess, "an app's memo is its own");
    const informerOf = (on: typeof runtime) =>
      on.runPromise(
        Effect.gen(function* () {
          return yield* Informer;
        }),
      );
    assert.notEqual(await informerOf(ownRuntime), await informerOf(runtime), "an app's informer is its own");
    assert.deepEqual([(await informerOf(ownRuntime))?.runs.size, mine.said.size], [0, 0]);
    assert.equal((await own.request(OPEN)).status, 200);
  });
});
