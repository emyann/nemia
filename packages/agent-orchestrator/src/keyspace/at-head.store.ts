/**
 * One read of a keyspace shared by every caller that asks while it is in flight at the same head: the cold start of a daemon, where each
 * request that overlaps the first pass would otherwise list and decode every run on its own. Built on Effect's `Cache`, which shares a
 * lookup in progress between callers of one key; its time-to-live is zero, so the entry goes when the lookup ends and nothing is held
 * between reads, and the key is the keyspace's head, so a caller that starts after a write never joins a read begun before it. A caller run
 * to its end at once (`Effect.runSync`) reads on its own, since it can be joined by nobody and a read it shared would suspend it. A lookup
 * that never suspends is shared with nobody, and needs no sharing: callers only overlap where it yields. A `RequestResolver` batches
 * distinct requests into one call, and every caller here asks for the same whole read, so there is nothing to batch.
 */
import { Cache, Effect, Scheduler } from 'effect';
import type { Keyspace } from './keyspace.store.ts';

/** How many heads a keyspace's cache holds at once: the reads in flight, which are few. */
const CAPACITY = 8;

/**
 * `read` made to run once for the callers of one keyspace that overlap at one head. Each keyspace has a cache of its own (a keyspace is one
 * object per file in a process, `keyspaceAt`), so every door over it reaches the same one.
 * @param read What is read of the keyspace: it must answer the same to every caller, and what it answers is only read by them.
 */
export const readOnceAtHead = <A, E>(read: (ks: Keyspace) => Effect.Effect<A, E>) => {
  const caches = new WeakMap<Keyspace, Cache.Cache<number, A, E>>();
  const cacheOf = (ks: Keyspace) => {
    const known = caches.get(ks);
    if (known !== undefined) return known;
    const made = Effect.runSync(Cache.make<number, A, E>({ capacity: CAPACITY, timeToLive: 0, lookup: () => read(ks) }));
    caches.set(ks, made);
    return made;
  };
  return (ks: Keyspace) =>
    Effect.gen(function* () {
      const scheduler = yield* Scheduler.Scheduler;
      if (scheduler.executionMode === 'sync') return yield* read(ks);
      const head = yield* ks.head;
      return yield* Cache.get(cacheOf(ks), head);
    });
};
