/**
 * A kind's watch from a revision, read off the keyspace (`Keyspace.sinceKind`) of the store `StoreRoot` names: the changes written after a
 * revision to the objects of a kind (`keyspaceReplay`), from Kine's rows for the prefixes it is made of and the change log for its tables,
 * merged by revision at one head; the revision each of its objects stands at is `kindRevisions`, beside it, from the records
 * `WATCHED_KINDS` says the kind is made of. A GET writes nothing here; nothing is kept between two reads.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { changesOf, kindWatchStart, WATCHED_KINDS, type KindChange, type RowFrom, type WatchedKind } from './kind-watch.ts';

/** What a replay answers: why a watch cannot start there, or the changes after it and the head it holds to. */
export type KindReplay = { readonly refused: 'gone' | 'ahead' } | { readonly changes: readonly KindChange[]; readonly head: number };

/**
 * The prefixes of the keyspace a kind is made of, each once.
 * @param kind The kind whose records are listed.
 */
export const prefixesOf = (kind: WatchedKind) => [...new Set(WATCHED_KINDS[kind].flatMap((s) => ('prefix' in s ? [s.prefix] : [])))];

/**
 * The tables of the keyspace a kind is made of, each once.
 * @param kind The kind whose rows are listed.
 */
export const tablesOf = (kind: WatchedKind) => [...new Set(WATCHED_KINDS[kind].flatMap((s) => ('table' in s ? [s.table] : [])))];

/**
 * The changes after revision `after` to the objects of `kind`: each object, or each of a namespace, whose records moved, as it is sent
 * (`changesOf`), with the keyspace head the replay holds to; or why a watch cannot start there — `gone`, a revision compaction removed or
 * one from before the kind moved into its table (410), `ahead`, one past the head (400).
 * @param kind The kind watched.
 * @param after The revision the watch starts after.
 */
export const keyspaceReplay = Effect.fn('keyspaceReplay')(function* (kind: WatchedKind, after: number) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const prefixes = prefixesOf(kind);
  const since = yield* keyspace.sinceKind(after, { prefixes, tables: tablesOf(kind) }, kindWatchStart);
  if (!('changes' in since)) {
    const refused: KindReplay = { refused: since.refused };
    return refused;
  }
  const before = new Map<string, string>();
  for (const prefix of prefixes)
    if (since.changes.some((c) => c.prefix === prefix))
      for (const [key, value] of yield* keyspace.before(after, prefix)) before.set(key, value);
  const rows: RowFrom[] = [
    ...since.changes.map((c) => ({
      prefix: c.prefix,
      key: c.key,
      revision: c.revision,
      createRevision: c.createRevision,
      deleted: c.deleted,
    })),
    ...since.tableChanges,
  ];
  rows.sort((a, b) => a.revision - b.revision);
  const changes: readonly KindChange[] = changesOf(kind, after, rows, before);
  const replayed: KindReplay = { changes, head: since.head };
  return replayed;
});

/** The keyspace's head of the store `StoreRoot` names: the position a list read after it stands at least at. */
export const keyspaceHead = Effect.fn('keyspaceHead')(function* () {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  return yield* keyspace.head;
});
