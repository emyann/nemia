/** The migration that gives the store's lists the indexes they are read by: one of `KEYSPACE_MIGRATIONS` (`schema.store.ts`). */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

/**
 * The indexes the store's lists are read by, each held to its statement by `test/read-plans.test.ts`: the stamps of every run off the
 * index alone, never the row past its `doc`; the finished runs newest first, of every factory and of one, which also count the runs by
 * state; the runs of a card by name; and a File by its name in any namespace. The four dropped are read by no statement.
 */
export const readIndexes = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`DROP INDEX runs_card_index`;
  yield* sql`DROP INDEX tries_task_index`;
  yield* sql`DROP INDEX run_duties_owed_index`;
  yield* sql`DROP INDEX proposals_phase_index`;
  yield* sql`CREATE INDEX runs_stamps_index ON runs (namespace, name, stamp_revision)`;
  yield* sql`CREATE INDEX runs_finished_index ON runs (state, finished_ms DESC, name) WHERE status IS NOT NULL`;
  yield* sql`CREATE INDEX runs_namespace_finished_index ON runs (run_namespace, state, finished_ms DESC, name) WHERE status IS NOT NULL`;
  yield* sql`CREATE INDEX runs_card_index ON runs (card, name) WHERE card IS NOT NULL`;
  yield* sql`CREATE INDEX files_name_index ON files (name)`;
});
