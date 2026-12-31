/** The migration that adds the table of the bytes no row names: one of `KEYSPACE_MIGRATIONS` (`schema.store.ts`). */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

/**
 * The bytes the store keeps that no row names (`strays`), a row for each found, by what it is and its name, never a path: when the feed
 * said it goes (`found_ms`), its size then, whether it waits on a person instead (`waits`), and whether its removal has begun
 * (`removing`). Written by `src/store-files/strays.store.ts`. A transcript's row is found by its session.
 */
export const strays = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE strays
(
	kind TEXT NOT NULL,
	name TEXT NOT NULL,
	found_ms INTEGER NOT NULL,
	size INTEGER,
	waits INTEGER NOT NULL,
	removing INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (kind, name)
) WITHOUT ROWID`;
  yield* sql`CREATE INDEX run_folders_transcript_index ON run_folders (name) WHERE kind = 'transcript'`;
});
