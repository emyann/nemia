/**
 * A task its step has left behind is closed once, and its try says it was set aside, wherever a pass is killed and in whatever order two
 * passes meet. The real sweep (`closeHeldOpen`) runs over a record moved by the real `roundFiled`, as a merge moves a step past its loop.
 * `exploreKills` cuts the passes before each of their writes, the move, the word on the try and the close, each led by a marker file,
 * since the search sees files alone; a `hasty` pass closes the task before the record says so. The recovery is the next passes, over the
 * record as last written and the task as the engine holds it.
 * `exploreEffects` runs two passes side by side, each read and write a place where the other can step in. A planted fault shows that each
 * search finds one: a pass that closes before the record says so, and an engine that takes a second close.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { exploreEffects, NotSwept } from '@emyann/tsverify/lifecycle/effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { aRun } from './run-walks.ts';
import type { Run } from '../src/record/record.ts';
import { roundFiled } from '../src/round/round.ts';
import { engineOf, type TaskView } from '../src/runtime-client.ts';
import type { StepSpec } from '../src/step/step.ts';
import { closeHeldOpen, closerOf } from '../src/tick/held.verb.ts';

const ROOT = scratch('wf-held-behind-kills-');
const TASK = 'r-1-land';
const STEPS = [
  { name: 'implement', kind: 'step', after: [] },
  { name: 'review', kind: 'step', after: ['implement'], loop: 'implement', rounds: 3 },
  { name: 'land', kind: 'step', after: ['review'] },
] as unknown as StepSpec[];
const MERGE = {
  step: 'review',
  target: 'implement',
  round: 1,
  by: 'merge' as const,
  merge: { target: 'implement', try: 2, onto: 'main', sha: 'abc', conflicts: [] },
};

/**
 * A run whose `land` signed off blocked, the record as last written, and the engine's hold of its task: `close` takes one close and
 * refuses the next, as the runtime does, unless `lax`; `wrote` is told before each write.
 */
const held = (wrote: (what: string) => void, lax = false) => {
  const state = { closed: 0, refused: 0 };
  let stored: Run = {
    ...aRun('r-1'),
    steps: { implement: { taskId: 'r-1-implement' }, review: { taskId: 'r-1-review' }, land: { taskId: TASK } },
  };
  const close = () =>
    Effect.suspend(() => {
      if (state.closed > 0 && !lax) {
        state.refused += 1;
        return Effect.fail(Object.assign(new Error(`${TASK} is closed already`), { exitCode: 2 }));
      }
      wrote('close');
      state.closed += 1;
      return Effect.void;
    });
  return {
    state,
    store: {
      read: () => Effect.sync(() => structuredClone(stored)),
      write: (run: Run) =>
        Effect.sync(() => {
          wrote('record');
          stored = run;
        }),
    },
    engine: {
      close,
      reported: () =>
        Effect.sync(() => new Map(state.closed > 0 ? [] : [[TASK, { id: TASK, phase: 'input-required' } as unknown as TaskView]])),
    },
    invariant: () => {
      if (state.closed !== 1) return `closed ${state.closed} times`;
      if (state.refused > 1) return `refused ${state.refused} times`;
      return stored.steps.land?.tries?.[0]?.setAside === undefined ? 'closed, and the record does not say it was set aside' : null;
    },
  };
};
type Held = ReturnType<typeof held>;

/** The merge filed, where the record does not say it was: `land` is moved behind, its task still waiting. */
const moved = Effect.fnUntraced(function* (store: Held['store']) {
  const run = yield* store.read();
  if (run.steps.land?.taskId !== TASK) return;
  yield* store.write({ ...run, steps: roundFiled(STEPS, run, MERGE, 'r-1-implement-try2') });
});

/** One pass's sweep over the record and the tasks as they stand, and the record written where it told something. */
const swept = Effect.fnUntraced(function* ({ store, engine }: Pick<Held, 'store' | 'engine'>) {
  const run = yield* store.read();
  const e = Object.assign(engineOf(testEngine().layer), { close: engine.close });
  const read = {
    steps: STEPS,
    phaseOf: () => 'succeeded' as const,
    signedOff: () => undefined,
    asked: () => false,
    spendOf: () => undefined,
    verdictOf: () => undefined,
  };
  const { told } = yield* closeHeldOpen(run, read, closerOf(e, new Map(), yield* engine.reported()));
  if (told) yield* store.write(run);
});

describe('a pass killed between the step moving behind and the close', () => {
  const world = (hasty: boolean) => () => {
    const dir = fs.mkdtempSync(path.join(ROOT, 'w-'));
    let marks = 0;
    const h = held((what) => fs.writeFileSync(path.join(dir, `${what}-${++marks}`), ''));
    const passes = Effect.gen(function* () {
      yield* moved(h.store);
      if (hasty && h.state.closed === 0) yield* h.engine.close();
      for (let n = 0; n < 3; n++) yield* swept(h);
    });
    return { program: () => void Effect.runSync(passes), recovery: () => void Effect.runSync(passes), invariant: h.invariant };
  };
  test('leaves the task for the next pass: closed once, and told on its try', async () => {
    await exploreKills(world(false));
  });
  test('REFUSED: a close made before the record says so leaves a task closed that nothing explains', async () => {
    const failed = await exploreKills(world(true)).then(
      () => undefined,
      (err: unknown) => err,
    );
    assert.ok(failed instanceof NotExplored);
    assert.equal(failed.verdict.status, 'broken');
  });
});

/** Each method of `group` answering after a wait, as a store or an engine another writer holds does. */
const waiting = <G extends object>(group: G) =>
  Object.fromEntries(
    Object.entries(group).map(([name, method]) => [
      name,
      (...args: unknown[]) =>
        Effect.andThen(
          Effect.promise(async () => {}),
          method(...args),
        ),
    ]),
  ) as G;

describe('two passes over the same task', () => {
  const searched = (lax: boolean) =>
    exploreEffects(async ({ through, budgeted }) => {
      const h = held(() => {}, lax);
      await Effect.runPromise(moved(h.store));
      const met = { store: through('store', waiting(h.store)), engine: through('engine', waiting(h.engine)) };
      const passes = () => Effect.runPromise(budgeted(Effect.andThen(swept(met), swept(met))));
      return {
        actors: { one: passes, other: passes },
        invariant: (ended) => {
          for (const name of ['one', 'other'] as const) if (!ended(name).ok) return `${name} failed: ${String(ended(name).error)}`;
          return h.invariant();
        },
      };
    });
  test('in no order tried is it closed twice, or refused more than once', async () => {
    await searched(false);
  });
  test('REFUSED: an engine that takes a second close is given one', async () => {
    const failed = await searched(true).then(
      () => undefined,
      (err: unknown) => err,
    );
    assert.ok(failed instanceof NotSwept);
    assert.equal(failed.verdict.status, 'broken');
  });
});
