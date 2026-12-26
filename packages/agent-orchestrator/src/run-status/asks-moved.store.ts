/**
 * The runs whose asks moved since a revision of the store: what the feed's stream says (`asked`), so a viewer reads an ask before the pass
 * that acts on it writes a line.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { askedRowsSince, stepsAsked } from '../runs/asks-beside.store.ts';
import { recordIn } from './run-status.store.ts';

/**
 * The runs with an ask still waiting whose row moved after a revision, and the revision read to: what the feed's stream says as `asked`.
 * @param after The revision read to before, or 0 for every run with one.
 */
export const asksMovedSince = Effect.fn('asksMovedSince')(function* (after: number) {
  const keyspace = yield* keyspaceAt(keyspaceFile(yield* StoreRoot)).pipe(Effect.orDie);
  const head = yield* keyspace.head;
  if (head <= after) return { runs: [], head };
  const rows = yield* askedRowsSince(keyspace, after);
  const runs = rows.flatMap((row) => {
    const record = recordIn(row.status);
    if (record === null || 'unjudged' in record) return [];
    return stepsAsked(record.status.steps, row.asks).some((step) => step.pendingAsk !== undefined) ? [row.name] : [];
  });
  return { runs, head };
});
