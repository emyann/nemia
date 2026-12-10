/**
 * A kind's watch from a revision and the head a list of it stands at, read off the keyspace (`keyspaceReplay`, `keyspaceHead`): a Run's from
 * the change log of the `runs` table, as a Proposal's from its own.
 */
import { Effect } from 'effect';
import type { WatchedKind } from './kind-watch.ts';
import { keyspaceHead, keyspaceReplay, type KindReplay } from './kind-watch.store.ts';

/**
 * The changes after revision `after` to the objects of `kind`: each object, or each of a namespace, whose records moved, as it is sent,
 * with the head the replay holds to; or why a watch cannot start there — `gone`, a revision compaction removed (410), `ahead`, one past the
 * head (400).
 * @param kind The kind watched.
 * @param after The revision the watch starts after.
 */
export const kindReplay = Effect.fn('kindReplay')(function* (kind: WatchedKind, after: number) {
  const replayed: KindReplay = yield* keyspaceReplay(kind, after);
  return replayed;
});

/**
 * The head a watch of `kind` holds to and a list of it stands at: the keyspace's of the store `StoreRoot` names.
 * @param kind The kind watched.
 */
export const kindHead = Effect.fn('kindHead')(function* (kind: WatchedKind) {
  return yield* keyspaceHead();
});
