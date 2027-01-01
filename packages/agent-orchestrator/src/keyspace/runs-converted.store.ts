/** The migration `0037_runs_converted` of the keyspace (`schema.store.ts`): the conversion of old runs to the frozen store ends. */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

/**
 * That it ran says the store held no unconverted run, which the loader asks before it runs (`unconvertedRefused`, `keyspace.store.ts`) and
 * never again. The marks of the conversions go, and the rows of the home a run kept of its own.
 */
export const runsConverted = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`DELETE FROM conversions WHERE namespace = '' AND name IN ('frozen', 'home')`;
  yield* sql`DELETE FROM run_folders WHERE kind = 'home'`;
});
