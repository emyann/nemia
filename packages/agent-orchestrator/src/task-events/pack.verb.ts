/**
 * The daemon's sweep that packs the journals of settled tasks (`journalPacking`, the loop it forks; `journalsPackedOnce`, one pass).
 * Level-triggered: it decides from the rows as they are (`quietTasks`, `packDue`) and carries nothing between passes, so a restart
 * finishes what was left. It wakes on no write: a journal is due by its age, which only time moves.
 */
import { Clock, Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { paced } from '../pace/paced.verb.ts';
import { journalSummaryOf } from '../runtime-client.ts';
import { JOURNAL_HOLD, PACK_BYTES, packDue, packsOf } from './packs.ts';
import { journalBytes, packWritten, quietTasks } from './packs.store.ts';

/** How often the daemon looks for journals to pack: every hour. A look reads each settled task's last entry alone. */
const PACK_EVERY = '1 hour';

const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

/**
 * One pass over the store `home` at `now`: every journal past its hold packed, one pack to a transaction, other work let in between
 * two. Answers how many journals and bytes went into how many packs, said once where any did.
 * @param home The store's root folder.
 * @param now The time the pass is made at, in milliseconds.
 */
export const journalsPackedOnce = Effect.fn('journalsPackedOnce')(function* (home: string, now: number) {
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const quiet = yield* quietTasks(keyspace.rows);
  const oldest = quiet.reduce<number | null>((least, task) => (least === null ? task.quietSince : Math.min(least, task.quietSince)), null);
  const upTo = packDue(oldest, now, JOURNAL_HOLD);
  const total = { journals: 0, bytes: 0, packs: 0, packed: 0 };
  if (upTo === null) return total;
  const due = yield* Effect.forEach(
    quiet.filter((task) => task.quietSince <= upTo),
    (task) => Effect.map(journalBytes(keyspace.rows, task.id), (bytes) => ({ ...task, bytes })),
  );
  for (const tasks of packsOf(due, PACK_BYTES)) {
    const done = yield* packWritten(keyspace, tasks, journalSummaryOf);
    total.journals += done.journals;
    total.bytes += done.bytes;
    total.packed += done.packed;
    if (done.journals > 0) total.packs++;
    yield* Effect.yieldNow;
  }
  if (total.journals > 0)
    yield* Effect.logInfo(
      `packed the journals of ${total.journals} settled tasks: ${megabytes(total.bytes)} into ${total.packs} packs of ${megabytes(total.packed)}`,
    );
  return total;
});

/** The packing of the store `StoreRoot` names, for as long as the daemon runs (`paced`). */
export const journalPacking = () =>
  Effect.flatMap(StoreRoot, (home) =>
    paced(() => Effect.flatMap(Clock.currentTimeMillis, (now) => journalsPackedOnce(home, now)), {
      every: PACK_EVERY,
      words: 'The journals of settled tasks could not be packed this sweep',
    }),
  );
