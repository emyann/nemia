/**
 * The signal the keyspace and the chat publish to (`StoreWrites`): a name published where a hub is provided reaches a loop that
 * subscribed, and where none is, nothing happens. What a loop does with it is `paced`'s (`forget/prune/paced.verb.test.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer, PubSub } from 'effect';
import { storeWritesLayer, StoreWrites, writesPublished } from './pace.store.ts';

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
