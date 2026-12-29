/**
 * What is remembered of the lifecycle events told of a run, a row beside the run's (`run_events`): made with the run (`eventsMadeIn`),
 * gone with it (`runRemoved`), and moved by the Run door's `events` alone (`eventMethods`). One transaction reads the row, asks what is
 * due, writes the feed's lines (`feedLinesPut`) and the row after them, so neither is there without the other: a process killed before it
 * commits left nothing told, and the next pass tells the same; one killed after it left both. A run with no row was made before events
 * were told. The row is no part of the run as it is served, so a write of it moves neither the run's revision nor its watch.
 */
import { Effect, Schema } from 'effect';
import type { RunTold } from '../../contracts/run-events-due.contract.ts';
import { feedLinesPut } from '../feed/feed.store.ts';
import type { FeedAppended } from '../feed/published.ts';
import type { KeyTxn } from '../keyspace/keyspace.store.ts';
import { untold } from '../run-events/run-events.ts';
import type { Marking, Shape } from './marks.store.ts';
import { runRow, type RowReads } from './rows.store.ts';

const toldRead = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ tells: Schema.Array(Schema.String), said: Schema.Array(Schema.String), standing: Schema.Array(Schema.String) }),
  ),
);

/** What the run's row keeps, null where it has none. */
const toldOf = (from: RowReads, id: string) =>
  Effect.map(from.rows.all<{ readonly doc: string }>('SELECT doc FROM run_events WHERE run = ?', [id]), ([row]) => {
    const told: RunTold | null = row === undefined ? null : toldRead(row.doc);
    return told;
  });

/** The run's row written, over the one there. */
const toldPut = (tx: KeyTxn, id: string, told: RunTold) =>
  tx.rows.run('INSERT INTO run_events (run, doc) VALUES (?, ?) ON CONFLICT (run) DO UPDATE SET doc = excluded.doc', [
    id,
    JSON.stringify(told),
  ]);

/** Whether a row that keeps `before` holds all `after` says, so nothing is owed a write. */
const same = (before: RunTold | null, after: RunTold) =>
  before !== null && (['tells', 'said', 'standing'] as const).every((key) => JSON.stringify(before[key]) === JSON.stringify(after[key]));

/**
 * A new run's row, in the transaction that makes the run: nothing told of it yet, so each of its events is told from its start.
 * @param tx The transaction.
 * @param id The run's id.
 */
export const eventsMadeIn = (tx: KeyTxn, id: string) => toldPut(tx, id, untold());

/** The Run door's events, over where to write inside one transaction and where to read. */
export function eventMethods({ inside, held }: Marking) {
  const events: Shape['events'] = {
    tell: (id, due) =>
      Effect.gen(function* () {
        const ks = yield* held;
        if (ks === undefined) return null;
        const before = yield* toldOf(ks, id);
        if (same(before, due(before).told)) return null;
        return yield* inside((tx) =>
          Effect.gen(function* () {
            if ((yield* runRow(tx, id)) === undefined) return null as FeedAppended | null;
            const told = yield* toldOf(tx, id);
            const now = due(told);
            if (same(told, now.told)) return null;
            yield* toldPut(tx, id, now.told);
            return now.lines.length === 0 ? null : yield* feedLinesPut(tx, now.lines);
          }),
        );
      }),
  };
  return events;
}
