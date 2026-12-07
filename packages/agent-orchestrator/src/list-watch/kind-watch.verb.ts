/**
 * A kind's watch from a revision and the head a list of it stands at: a Run's from the status cache (`statusReplay`, `statusHead`), with
 * no read of the store, any other kind's read off the keyspace (`keyspaceReplay`, `keyspaceHead`).
 */
import { Effect } from 'effect';
import { statusHead, statusReplay } from '../run-status/status-cache.verb.ts';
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
  const replayed: KindReplay = kind === 'Run' ? yield* statusReplay(after) : yield* keyspaceReplay(kind, after);
  return replayed;
});

/**
 * The head a watch of `kind` holds to and a list of it stands at: the status cache's for a Run (no read of the store), the keyspace's
 * of the store `StoreRoot` names for any other kind.
 * @param kind The kind watched.
 */
export const kindHead = Effect.fn('kindHead')(function* (kind: WatchedKind) {
  return kind === 'Run' ? yield* statusHead() : yield* keyspaceHead();
});
