/** The migration `0036_journals_imported` of the keyspace (`schema.store.ts`): the import of the runtime's journals ends. */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import { StoreOpened } from './headers-moved.store.ts';

/** What is at `at`, no link followed, undefined where nothing is. */
const entryAt = (at: string) => fs.lstatSync(at, { throwIfNoEntry: false });

/**
 * The copy at `from` moved to `to`, whole by one rename or not at all; throws where it is not. It never goes through a link in place of
 * `imported/`, a folder the disk sweep does not look at and nobody would then be told of.
 */
const renamed = (from: string, to: string) => {
  if (entryAt(from)?.isDirectory() !== true) throw new Error('it is a link, or no folder');
  const parent = path.dirname(to);
  const made = fs.mkdirSync(parent, { recursive: true });
  try {
    if (entryAt(parent)?.isDirectory() !== true) throw new Error(`${parent} is a link`);
    fs.renameSync(from, to);
  } catch (err) {
    if (made !== undefined) fs.rmdirSync(parent);
    throw err;
  }
};

/** The copy of the store `home` moved (`renamed`), said in the log; one that cannot be is left whole, a warning naming it. */
const copyMoved = (home: string) => {
  const from = path.join(home, 'engine', 'imported');
  const to = path.join(home, 'imported', 'engine');
  return Effect.try({
    try: () => {
      if (entryAt(from) === undefined) return false;
      renamed(from, to);
      return true;
    },
    catch: (err) => (err instanceof Error ? err.message : String(err)),
  }).pipe(
    Effect.flatMap((moved) =>
      moved
        ? Effect.logInfo(`The copy of the runtime's old journals was moved from ${from} to ${to}: the feed says when it goes.`)
        : Effect.void,
    ),
    Effect.catch((why) =>
      Effect.logWarning(
        `The copy of the runtime's old journals at ${from} was not moved (${why}). Nothing reads it, it can hold old secret values and Nemia does not remove it: remove it by hand (\`rm -r '${from}'\`).`,
      ),
    ),
  );
};

/**
 * That it ran says the store held no journal of the runtime as a file, which the loader asks before it runs (`formerRefused`,
 * `keyspace.store.ts`) and never again. The table of the imports goes, and the copy the import kept in `engine/imported/` is moved under
 * `imported/`, whose notice, hold and removal are the disk sweep's (`src/store-files/imported-folder.store.ts`). What was announced of
 * that folder is dropped wherever the copy is in it, moved by this open or by one cut before its commit, so its notice starts again with
 * the copy counted. A copy that cannot be moved stops no open: `nemia doctor` says it for as long as it is there.
 */
export const journalsEnded = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`DROP TABLE IF EXISTS task_imports`;
  const home = yield* StoreOpened;
  if (home === undefined) return;
  yield* copyMoved(home);
  if (fs.existsSync(path.join(home, 'imported', 'engine'))) yield* sql`DELETE FROM conversions WHERE namespace = '' AND name = 'imported'`;
});
