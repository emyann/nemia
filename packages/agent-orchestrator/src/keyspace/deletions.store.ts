/** The migration `0034_deletions` of the keyspace (`schema.store.ts`): the files kept past their run, and the deletes of factories. */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

/**
 * What a delete leaves and what is left of one: a files folder whose run was deleted and its files kept (`run_gone`), and the factory its
 * run was of where that was deleted since (`former_factory`), each found by an index of its own; and the deletes of factories
 * (`factory_deletions`), a row for each name, its `state` beside its record. Written by `src/store-files/products-gone.store.ts` and
 * `src/factory/deletion/deletion.store.ts`. A folder of before is of a run that is there.
 */
export const deletions = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE product_folders ADD COLUMN run_gone INTEGER NOT NULL DEFAULT 0`;
  yield* sql`ALTER TABLE product_folders ADD COLUMN former_factory TEXT`;
  yield* sql`CREATE INDEX product_folders_gone_index ON product_folders (factory) WHERE run_gone = 1`;
  yield* sql`CREATE INDEX product_folders_former_index ON product_folders (former_factory) WHERE former_factory IS NOT NULL`;
  yield* sql`CREATE TABLE factory_deletions
(
	namespace TEXT NOT NULL, name TEXT NOT NULL,
	revision INTEGER NOT NULL, created_revision INTEGER NOT NULL,
	state TEXT NOT NULL, doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`;
});
