/** The migration that gives a finished run's folders and transcripts their days: one of `KEYSPACE_MIGRATIONS` (`schema.store.ts`). */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

/** How long a run that had ended before its folders had a clock keeps them once they have one, at the least, in milliseconds. */
const FOLDERS_NOTICE = 7 * 24 * 60 * 60 * 1000;

/**
 * How long a finished run keeps its folders: the days a factory sets for its own (`retention`), the transcripts Nemia let go of a run
 * (`let_go`), marked before the first is removed, and the moment before which none of a run's folders goes (`folders_not_before`), which
 * only a run that had ended by now is given, so what is past its clock already is announced before it goes. Each of those is due a look.
 */
export const folderRetention = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE retention
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`;
  yield* sql`ALTER TABLE runs ADD COLUMN let_go TEXT`;
  yield* sql`ALTER TABLE runs ADD COLUMN folders_not_before INTEGER`;
  yield* sql`UPDATE runs SET teardown_due = 0, folders_not_before = CAST(ROUND(unixepoch('subsec') * 1000) AS INTEGER) + ${FOLDERS_NOTICE}
    WHERE state = 'finished' OR phase IN ('failed', 'stopped')`;
});
