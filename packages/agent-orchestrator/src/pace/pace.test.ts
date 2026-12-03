/**
 * What `paced` does that no loop's own test proves again: its passes are the backstop apart where nothing wakes it; a name under its
 * wakes brings the next pass at the floor, before the backstop; a name outside them, or under an exception, brings nothing; a burst is
 * one pass; a name written during a pass is not lost; a pass that moved something is followed at the floor; a wake after the floor has
 * passed waits no more; and a failed pass is said once where the loop has words, and ends the loop where it has none. The signal the
 * keyspace and the chat publish to is held here too. All on a steered clock (`steeredClock`), each rest read off the clock.
 */
import { describe, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Exit, Fiber, Layer, Logger, PubSub } from 'effect';
import { until } from 'agent-runtime/testing';
import { steeredClock } from '../../test/steered.ts';
import { paced, storeWritesLayer, StoreWrites, writesPublished, type Pace } from './pace.ts';

/** The loop's wakes, on a hub of the test's own. */
const wakes = (hub: PubSub.PubSub<string>) => ({ hub, under: ['/registry/'], except: ['/registry/runstatus/'] });

/**
 * A loop run on a steered clock: the passes it made, the clock, and the hub it wakes on.
 * @param t The test, whose end interrupts the loop.
 * @param pace The loop's pace, given the hub it wakes on.
 * @param during The names pass `n` publishes while it runs, none by default.
 */
async function looping(
  t: TestContext,
  pace: (hub: PubSub.PubSub<string>) => Pace<number>,
  during: (n: number) => readonly string[] = () => [],
) {
  const hub = await Effect.runPromise(PubSub.unbounded<string>());
  const clock = steeredClock();
  let passes = 0;
  const loop = Effect.runFork(
    paced(
      () =>
        Effect.gen(function* () {
          passes++;
          for (const name of during(passes)) yield* PubSub.publish(hub, name);
          return passes;
        }),
      pace(hub),
    ).pipe(Effect.provide(clock.layer)),
  );
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
  const rested = (times: number) => until(t, () => clock.asked.length >= times, `the loop has asked ${times} rests`, { bell: clock.bell });
  const publish = (name: string) => Effect.runPromise(PubSub.publish(hub, name));
  return { clock, rested, publish, passes: () => passes };
}

describe('paced: when the next pass comes', () => {
  test('with no wakes, a pass comes each backstop and the clock is asked only that', async (t) => {
    const l = await looping(t, () => ({ every: '5 seconds' }));
    await l.rested(1);
    await l.clock.adjust(4_999);
    assert.deepEqual([l.passes(), l.clock.asked], [1, [5_000]]);
    await l.clock.adjust(1);
    await l.rested(2);
    assert.deepEqual([l.passes(), l.clock.asked], [2, [5_000, 5_000]]);
  });

  test('a name under its wakes brings the next pass at the floor, before the backstop', async (t) => {
    const l = await looping(t, (hub) => ({ every: '5 seconds', floor: '1 second', wakes: wakes(hub) }));
    await l.rested(1);
    await l.publish('/registry/runs/a');
    await l.rested(2);
    assert.deepEqual(l.clock.asked, [5_000, 1_000]);
    await l.clock.adjust(999);
    assert.equal(l.passes(), 1);
    await l.clock.adjust(1);
    await l.rested(3);
    assert.equal(l.passes(), 2);
  });

  test('a name outside its wakes, or under an exception, brings nothing: the next pass is the backstop', async (t) => {
    const l = await looping(t, (hub) => ({ every: '5 seconds', floor: '1 second', wakes: wakes(hub) }));
    await l.rested(1);
    await l.publish('/chat/');
    await l.publish('/registry/runstatus/a');
    await l.clock.adjust(4_999);
    assert.deepEqual([l.passes(), l.clock.asked], [1, [5_000]]);
    await l.clock.adjust(1);
    await l.rested(2);
    assert.equal(l.passes(), 2);
  });

  test('a burst of names is one pass', async (t) => {
    const l = await looping(t, (hub) => ({ every: '5 seconds', floor: '1 second', wakes: wakes(hub) }));
    await l.rested(1);
    for (const name of ['/registry/runs/a', '/registry/runs/b', '/registry/cards/c']) await l.publish(name);
    await l.rested(2);
    await l.clock.adjust(1_000);
    await l.rested(3);
    assert.equal(l.passes(), 2);
    await l.clock.adjust(4_999);
    assert.equal(l.passes(), 2, 'the burst left nothing queued: the next pass is the backstop');
  });

  test('a name written during a pass is not lost: one more pass at the floor, and no more', async (t) => {
    const l = await looping(
      t,
      (hub) => ({ every: '5 seconds', floor: '1 second', wakes: wakes(hub) }),
      (n) => (n === 1 ? ['/registry/runs/a'] : []),
    );
    await l.rested(2);
    assert.deepEqual(l.clock.asked, [5_000, 1_000]);
    await l.clock.adjust(1_000);
    await l.rested(3);
    assert.equal(l.passes(), 2);
    await l.clock.adjust(4_999);
    assert.equal(l.passes(), 2);
  });

  test('a pass that moved something is followed at the floor with nothing published', async (t) => {
    const l = await looping(t, () => ({ every: '5 seconds', floor: '1 second', again: (n: number) => n === 1 }));
    await l.rested(1);
    assert.deepEqual(l.clock.asked, [1_000]);
    await l.clock.adjust(1_000);
    await l.rested(2);
    assert.deepEqual([l.passes(), l.clock.asked], [2, [1_000, 5_000]]);
  });

  test('a wake that comes after the floor has passed starts the pass with no rest asked', async (t) => {
    const l = await looping(t, (hub) => ({ every: '5 seconds', floor: '1 second', wakes: wakes(hub) }));
    await l.rested(1);
    await l.clock.adjust(2_000);
    await l.publish('/registry/runs/a');
    await l.rested(2);
    assert.deepEqual([l.passes(), l.clock.asked], [2, [5_000, 5_000]]);
  });
});

describe('paced: a pass that fails', () => {
  test('with words, is said once while its reason stands, and the loop goes on', async (t) => {
    const clock = steeredClock();
    const said: string[] = [];
    const keeper = Logger.make(({ message }) => void said.push((Array.isArray(message) ? message : [message]).join(' ')));
    let passes = 0;
    const loop = Effect.runFork(
      paced(
        () =>
          Effect.suspend(() => {
            passes++;
            return passes < 4 ? Effect.fail(new Error('the store is gone')) : Effect.succeed(passes);
          }),
        { every: '5 seconds', words: 'The sweep failed' },
      ).pipe(Effect.provide(clock.layer), Effect.provide(Logger.layer([keeper]))),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
    for (const times of [1, 2, 3, 4]) {
      await until(t, () => clock.asked.length >= times, `rest ${times}`, { bell: clock.bell });
      await clock.adjust(5_000);
    }
    await until(t, () => passes === 5, 'a fifth pass', { bell: clock.bell });
    assert.deepEqual(said, ['The sweep failed: the store is gone']);
  });

  test('without words, ends the loop with its failure', async () => {
    const clock = steeredClock();
    const exit = await Effect.runPromiseExit(
      paced(() => Effect.fail(new Error('lease lost')), { every: '5 seconds' }).pipe(Effect.provide(clock.layer)),
    );
    assert.ok(Exit.isFailure(exit));
  });
});

describe("the store's writes", () => {
  test('a name published where a hub is provided reaches a subscriber; where none is, nothing happens', async () => {
    const heard = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const hub = yield* StoreWrites;
          assert.ok(hub);
          const sub = yield* PubSub.subscribe(hub);
          yield* writesPublished(['/registry/runs/a', '/registry/runs/b']);
          return yield* PubSub.takeBetween(sub, 0, 10);
        }).pipe(Effect.provide(Layer.fresh(storeWritesLayer()))),
      ),
    );
    assert.deepEqual(heard, ['/registry/runs/a', '/registry/runs/b']);
    await Effect.runPromise(writesPublished(['/registry/runs/a']));
  });
});
