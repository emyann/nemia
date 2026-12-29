/**
 * The pace of a loop: when the daemon's next pass runs, the one rule every control loop and sweep keeps, as Kubernetes' controllers keep
 * it. An event decides when a loop runs (a key the store wrote, a word the chat took); the loop then reads the current state and acts on
 * that alone, never on the event's content; and a timer, its backstop, runs it anyway, for every write no event reaches. `followFeed`
 * (`feed/feed.verb.ts`) is the same shape for a reader: it wakes on the feed's hub and keeps a beat.
 *
 * Here: the signal (`StoreWrites`, which the keyspace, the chat and what files a task publish to: `writesPublished`); the loop that
 * waits on it (`paced`) is `paced.verb.ts`'s, a verb, as the sweeps' loop was. A store: it keeps one hub in the process, and reads no
 * file. A process that provides no signal (`storeWritesLayer`) has loops that run on their backstop alone.
 */
import { Context, Effect, Layer, PubSub } from 'effect';

/**
 * The names of the keys the store wrote, in this process: a sliding `PubSub`, or none. None by default: a process that provides no hub
 * (`storeWritesLayer`), as `--local` and a `nemia tick` by hand do not, publishes nothing, and its loops run on their backstop. A name
 * is only that something under it was written; no loop reads more of it than its prefix.
 */
export const StoreWrites = Context.Reference<PubSub.PubSub<string> | undefined>('nemia/StoreWrites', {
  defaultValue: () => undefined,
});

/**
 * The name said by what files or stops a task of the engine outside a pass and writes no key: a program's beat, and a command asked in a
 * run. The engine's next move is then made at once, and not on the backstop.
 */
export const ENGINE_MOVED = '/engine';

/**
 * One hub for the process, made once by its layer and shut down as the layer's scope closes: sliding, so a write never waits for a loop,
 * and a loop that lags loses only names, any one of which means the same, wake.
 * @param capacity The most names the hub holds for a loop that lags, 1024 where not given.
 */
export const storeWritesLayer = (capacity = 1024) =>
  Layer.effect(StoreWrites, Effect.acquireRelease(PubSub.sliding<string>(capacity), PubSub.shutdown));

/**
 * Says that the store wrote `names`, to the loops that wake on them: nothing where the process provides no hub.
 * @param names The keys, or the prefix of the files, that were written.
 */
export const writesPublished = (names: readonly string[]) =>
  Effect.gen(function* () {
    const hub = yield* StoreWrites;
    if (hub !== undefined && names.length > 0) yield* PubSub.publishAll(hub, names);
  });
