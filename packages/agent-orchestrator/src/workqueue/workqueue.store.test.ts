/**
 * The work queue keeps client-go's guarantees (`workqueue.store.ts`): one test for each, on a clock no real time moves.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Fiber } from 'effect';
import { until } from 'agent-runtime/testing';
import { steeredClock } from '../../test/steered.ts';
import { workQueueStep, EMPTY_QUEUE, type QueueMove, type QueueState } from './workqueue.ts';
import { makeWorkQueue } from './workqueue.store.ts';

const run = <A>(program: Effect.Effect<A, never, import('effect').Scope.Scope>) => Effect.runPromise(Effect.scoped(program));

test('a key added twice is taken once', async () => {
  const taken = await run(
    Effect.gen(function* () {
      const q = yield* makeWorkQueue();
      yield* q.add('a');
      yield* q.add('b');
      yield* q.add('a');
      const first = yield* q.take;
      const second = yield* q.take;
      return { first, second, left: yield* q.waiting };
    }),
  );
  assert.deepEqual(taken, { first: 'a', second: 'b', left: [] });
});

test('keys added together are all queued before a waiting take is answered', async () => {
  const seen = await run(
    Effect.gen(function* () {
      const q = yield* makeWorkQueue();
      const waiting = yield* Effect.forkChild(q.take);
      yield* q.addAll(['a', 'b', 'c', 'a']);
      const first = yield* Fiber.join(waiting);
      return { first, left: yield* q.waiting };
    }),
  );
  assert.deepEqual(seen, { first: 'a', left: ['b', 'c'] });
});

test('a key added while it is held is not taken until done, then is taken again', async () => {
  const seen = await run(
    Effect.gen(function* () {
      const q = yield* makeWorkQueue();
      yield* q.add('a');
      assert.equal(yield* q.take, 'a');
      yield* q.add('a');
      const during = yield* q.waiting;
      yield* q.done('a');
      const after = yield* q.waiting;
      return { during, after, again: yield* q.take };
    }),
  );
  assert.deepEqual(seen, { during: [], after: ['a'], again: 'a' });
});

test('a take waits for a key, and an ended queue answers undefined', async () => {
  const [first, ended] = await run(
    Effect.gen(function* () {
      const q = yield* makeWorkQueue();
      const waiting = yield* Effect.forkChild(q.take);
      yield* q.add('x');
      const first = yield* Fiber.join(waiting);
      const next = yield* Effect.forkChild(q.take);
      yield* q.shutdown;
      yield* q.add('y');
      return [first, yield* Fiber.join(next)] as const;
    }),
  );
  assert.equal(first, 'x');
  assert.equal(ended, undefined);
});

test('addAfter queues the key once its delay has passed, and not before', async (t) => {
  const clock = steeredClock();
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const q = yield* makeWorkQueue();
        yield* q.addAfter('a', 5000);
        yield* Effect.promise(() => until(t, () => clock.asked.includes(5000), 'the delay asked', { bell: clock.bell }));
        yield* Effect.promise(() => clock.adjust(4900));
        assert.deepEqual(yield* q.waiting, []);
        yield* Effect.promise(() => clock.adjust(100));
        assert.deepEqual(yield* q.waiting, ['a']);
      }).pipe(Effect.provide(clock.layer)),
    ),
  );
});

test('addRateLimited waits the base, then twice, then four times, and forget starts again from the base', async (t) => {
  const clock = steeredClock();
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const q = yield* makeWorkQueue(1000, 30000);
        const lap = (ms: number) =>
          Effect.gen(function* () {
            const before = clock.asked.length;
            yield* q.addRateLimited('a');
            yield* Effect.promise(() => until(t, () => clock.asked.length > before, 'the wait asked', { bell: clock.bell }));
            assert.equal(clock.asked.at(-1), ms);
            yield* Effect.promise(() => clock.adjust(ms));
            assert.equal(yield* q.take, 'a');
            yield* q.done('a');
          });
        yield* lap(1000);
        yield* lap(2000);
        yield* lap(4000);
        assert.equal(yield* q.failures('a'), 3);
        yield* q.forget('a');
        assert.equal(yield* q.failures('a'), 0);
        yield* lap(1000);
      }).pipe(Effect.provide(clock.layer)),
    ),
  );
});

const hold = (state: QueueState, moves: readonly QueueMove[]) => moves.reduce((s, m) => workQueueStep(s, m).state, state);

test('what the contract does not prove holds over every sequence of moves of three keys', () => {
  const keys = ['a', 'b', 'c'];
  const walk = (state: QueueState, depth: number) => {
    const shaped =
      state.queued.every((k) => state.dirty.includes(k) && !state.processing.includes(k)) &&
      new Set(state.queued).size === state.queued.length &&
      new Set(state.dirty).size === state.dirty.length &&
      new Set(state.processing).size === state.processing.length;
    assert.ok(shaped, JSON.stringify(state));
    if (depth === 0) return;
    const moves: QueueMove[] = [
      ...keys.map((key) => ({ kind: 'add', key }) as const),
      { kind: 'take' },
      ...state.processing.map((key) => ({ kind: 'done', key }) as const),
    ];
    for (const m of moves) {
      const stepped = workQueueStep(state, m);
      if (m.kind === 'take' && stepped.taken !== null) {
        assert.ok(stepped.state.processing.includes(stepped.taken));
        assert.ok(!stepped.state.queued.includes(stepped.taken));
        assert.ok(!stepped.state.dirty.includes(stepped.taken));
      }
      walk(stepped.state, depth - 1);
    }
  };
  walk(EMPTY_QUEUE, 6);
  assert.deepEqual(hold(EMPTY_QUEUE, [{ kind: 'add', key: 'a' }]).queued, ['a']);
});
