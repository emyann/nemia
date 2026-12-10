/**
 * The keyspace's compaction, for as long as the daemon runs: every `KEYSPACE_COMPACT_EVERY`, the superseded rows and tombstones up to
 * the head the sweep of at least `KEYSPACE_WINDOW` ago saw removed (`compact`, as Kine compacts), so a watch can start from any revision
 * of the last 5 minutes at least and is refused `gone` before it. The sweeps' heads and times are rows of the file (`sweeps`), so a
 * restart carries nothing.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { paced } from '../forget/prune/free.verb.ts';
import { keyspaceAt, keyspaceFile, type Keyspace } from './keyspace.store.ts';
import { shrinkDue, STEPS_CONVERTED_KEY } from '../frozen/frozen-keys.ts';
import { stepsConvertedOf } from '../frozen/steps-converted.store.ts';
import { indexSweep } from '../definition-index/definition-index.store.ts';

/** How often the daemon compacts the keyspace: every 5 minutes, as etcd's history is kept by Kubernetes. */
const KEYSPACE_COMPACT_EVERY = '5 minutes';

/** How long a revision is kept at least: the window a watch can start from, in milliseconds. */
const KEYSPACE_WINDOW = 5 * 60_000;

/**
 * One compaction of the keyspace of the store `home`: the revision it compacted up to.
 * @param home The store's root folder.
 */
const compactOnce = (home: string) =>
  Effect.gen(function* () {
    const keyspace = yield* keyspaceAt(keyspaceFile(home));
    const to = yield* keyspace.compact(KEYSPACE_WINDOW, Date.now());
    yield* shrunkOnce(keyspace);
    return to;
  });

/**
 * The rebuild of the keyspace's file once the conversion of the steps is done and the compaction has passed it (`shrinkDue`): the key
 * of the conversion says it is done, and is written again with `shrunk: true` once the file is rebuilt. SQLite refusing the rebuild, a lock
 * another connection holds, leaves the key as it was, so the next sweep asks again.
 * @param keyspace The store's keyspace.
 */
export const shrunkOnce = (keyspace: Keyspace) =>
  Effect.gen(function* () {
    const held = yield* keyspace.docGet(STEPS_CONVERTED_KEY);
    if (held === undefined) return false;
    const done = stepsConvertedOf(held.value);
    if (!shrinkDue({ convertedAt: done.head, compacted: yield* keyspace.compacted, shrunk: done.shrunk })) return false;
    if (!(yield* keyspace.shrink)) return false;
    yield* keyspace
      .docWrite(STEPS_CONVERTED_KEY, { verb: 'update', expected: held.revision, value: JSON.stringify({ ...done, shrunk: true }) })
      .pipe(Effect.catchTag('KeyRefused', () => Effect.void));
    return true;
  });

/**
 * The compaction of the keyspace of the store `StoreRoot` names, for as long as the daemon runs (`paced`). It wakes on no write: it
 * compacts by the age of what it has seen, which only time moves, and its own writes would wake it for nothing.
 */
export const compaction = () =>
  Effect.flatMap(StoreRoot, (home) =>
    paced(() => compactOnce(home), { every: KEYSPACE_COMPACT_EVERY, words: 'The keyspace could not be compacted this sweep' }),
  );

/** How often the daemon reads the definitions' files again: a definition edited on disk has its revision this late at most. */
const DEFINITIONS_EVERY = '2 seconds';

/**
 * The definition index's sweep of the store `StoreRoot` names, for as long as the daemon runs (`paced`). It wakes on no write: it reads
 * the definitions' files, which a person edits by hand or another process writes.
 */
export const definitionSweep = () =>
  paced(() => indexSweep(), { every: DEFINITIONS_EVERY, words: 'The definition index could not be read this sweep' });
