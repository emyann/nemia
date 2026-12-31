/**
 * The program controller's pace (`programController`), on a steered clock: a write of the factories or of a Secret wakes a beat at the
 * floor, before its five seconds, and with no write the timer alone brings the next beat at five seconds. Its beat is read off the engine's
 * views: a program recorded as filed and held by the engine is asked of it, once, on each beat.
 */
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Fiber, PubSub } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { steeredClock } from './steered.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { programController } from '../src/controller/program.verb.ts';
import { StoreWrites } from '../src/pace/pace.store.ts';
import { EngineService, type Engine } from '../src/runtime-client.ts';

/** A controller on a steered clock of its own, over a store that records one program filed, and how many beats asked the engine of it. */
function controlled(t: TestContext) {
  const root = scratch('wf-program-controller-');
  fs.writeFileSync(
    path.join(root, 'programs.json'),
    JSON.stringify([{ id: 'p-1', program: 'p', shared: false, generation: 1, factories: ['mill'], leaving: [] }]),
  );
  let beats = 0;
  const engine = {
    view: (id: string) => {
      beats++;
      return Effect.succeed({ id, state: { filedAt: '2026-12-03T00:00:00.000Z', settled: null, stopRequested: false } });
    },
    stop: () => Effect.void,
  } as unknown as Engine;
  const hub = Effect.runSync(PubSub.sliding<string>(16));
  const clock = steeredClock();
  const loop = Effect.runFork(
    programController().pipe(
      Effect.provide(clock.layer),
      Effect.provideService(StoreRoot, root),
      Effect.provideService(EngineService, engine),
      Effect.provideService(StoreWrites, hub),
    ),
  );
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
  const publish = (name: string) => Effect.runSync(PubSub.publish(hub, name));
  return { clock, publish, beats: () => beats };
}

for (const [what, written] of [
  ['the factories', '/registry/applied/f'],
  ['a Secret', '/secrets/mill'],
] as const)
  test(`a write of ${what} wakes a beat at the floor, before five seconds; a key of neither wakes none`, WAITED, async (t) => {
    const c = controlled(t);
    await until(t, () => c.clock.asked.length === 1, 'the first beat done', { bell: c.clock.bell });
    c.publish('/registry/runs/a');
    await c.clock.adjust(999);
    assert.deepEqual([c.clock.asked, c.beats()], [[5_000], 1], 'a run written is no factory: no beat');
    c.publish(written);
    await until(t, () => c.clock.asked.includes(1), 'what is left of the floor asked', { bell: c.clock.bell });
    await c.clock.adjust(1);
    await until(t, () => c.beats() === 2, 'a beat at one second', { bell: c.clock.bell });
  });

test('with no write, the timer alone brings the next beat at five seconds', WAITED, async (t) => {
  const c = controlled(t);
  await until(t, () => c.clock.asked.length === 1, 'the first beat done', { bell: c.clock.bell });
  await c.clock.adjust(4_999);
  assert.equal(c.beats(), 1, 'a millisecond early, no beat');
  await c.clock.adjust(1);
  await until(t, () => c.beats() === 2, 'the second beat at five seconds', { bell: c.clock.bell });
});
