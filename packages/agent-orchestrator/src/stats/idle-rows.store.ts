/**
 * The rows of how long each factory was in each state (`activity_spans`), in the keyspace of the store `StoreRoot` names: read for the
 * stats' idle view, and read and written by the pass alone (`idle.verb.ts`). A row is one stretch of one state of one factory, or of all
 * together under `TOGETHER`; a factory has at most one open.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, type KeyTxn } from '../keyspace/keyspace.store.ts';
import type { SpanRow, SpanWrites } from './idle.ts';

const COLUMNS = 'factory, from_ms AS fromMs, to_ms AS toMs, seen_ms AS seenMs, state, idle_since_ms AS idleSinceMs';

const OPEN = `SELECT ${COLUMNS} FROM activity_spans WHERE to_ms IS NULL`;

const keyspaceHere = Effect.gen(function* () {
  return yield* keyspaceAt(keyspaceFile(yield* StoreRoot)).pipe(Effect.orDie);
});

const written = Effect.fnUntraced(function* (rows: KeyTxn['rows'], due: SpanWrites, at: number) {
  for (const { factory, toMs } of due.closed)
    yield* rows.run('UPDATE activity_spans SET to_ms = ?, seen_ms = ? WHERE factory = ? AND to_ms IS NULL', [toMs, toMs, factory]);
  for (const factory of due.dropped) yield* rows.run('DELETE FROM activity_spans WHERE factory = ? AND to_ms IS NULL', [factory]);
  for (const row of due.opened)
    yield* rows.run('INSERT INTO activity_spans (factory, from_ms, to_ms, seen_ms, state, idle_since_ms) VALUES (?, ?, NULL, ?, ?, ?)', [
      row.factory,
      row.fromMs,
      row.seenMs,
      row.state,
      row.idleSinceMs,
    ]);
  if (due.seen.length > 0)
    yield* rows.run('UPDATE activity_spans SET seen_ms = ? WHERE to_ms IS NULL AND factory IN (SELECT value FROM json_each(?))', [
      at,
      JSON.stringify(due.seen),
    ]);
});

const nothingDue = (due: SpanWrites) => due.closed.length + due.dropped.length + due.opened.length + due.seen.length === 0;

/**
 * What a look writes, written over the open rows: they are read first and nothing is locked where nothing is due, then read again and
 * written in one transaction, so two processes that look at once never leave a factory two open rows.
 * @param dueOf What is due over the open rows it is handed.
 * @param at The instant of the look.
 */
export const spansWritten = Effect.fnUntraced(function* (dueOf: (open: readonly SpanRow[]) => SpanWrites, at: number) {
  const keyspace = yield* keyspaceHere;
  if (nothingDue(dueOf(yield* keyspace.rows.all<SpanRow>(OPEN)))) return;
  yield* keyspace
    .within((tx) => Effect.flatMap(tx.rows.all<SpanRow>(OPEN), (open) => written(tx.rows, dueOf(open), at)))
    .pipe(Effect.orDie);
});

/** The first instant a row holds, or null where there is none. */
export const firstSpanMs = Effect.fnUntraced(function* () {
  const rows = yield* (yield* keyspaceHere).rows.all<{ readonly first: number | null }>('SELECT MIN(from_ms) AS first FROM activity_spans');
  return rows[0]?.first ?? null;
});

/**
 * The rows that overlap a stretch of time, and every open one, the oldest first.
 * @param fromMs The first instant of the stretch.
 * @param toMs The instant it ends at, not in it.
 */
export const spansOver = Effect.fnUntraced(function* (fromMs: number, toMs: number) {
  return yield* (yield* keyspaceHere).rows.all<SpanRow>(
    `${OPEN} UNION ALL SELECT ${COLUMNS} FROM activity_spans WHERE to_ms > ? AND from_ms < ? ORDER BY fromMs`,
    [fromMs, toMs],
  );
});
