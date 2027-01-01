/**
 * The runs of a store still as a release before the frozen store wrote them: read once, by the keyspace's loader (`keyspace.store.ts`),
 * before this release migrates a store it never opened, and never again. Which run is one is `runUnconverted`'s. It reads each run's record
 * and, in a store no daemon marked converted, the names of the folders in the run's own; it changes nothing.
 */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import { runFolderNames } from '../store-files/paths.store.ts';
import { installing } from './former-records.store.ts';
import { runUnconverted } from './unconverted-runs.ts';

/**
 * The ids of the runs of the store `home` that are unconverted, by name. Read in the transaction the caller is in. A record that is no JSON
 * names nothing and is taken as converted: it stops no open, and is refused where it is read.
 * @param home The store's root folder.
 */
export const unconvertedRuns = (home: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const marks = yield* sql`SELECT name FROM conversions WHERE namespace = '' AND name IN ('frozen', 'home')`;
    const marked = marks.length === 2;
    const runs = yield* sql<{ name: string; agents: number; home: number }>`SELECT name,
      CASE WHEN json_valid(doc) THEN json_type(doc, '$.agentFiles') IS NOT NULL ELSE 1 END AS agents,
      CASE WHEN json_valid(doc) THEN json_type(doc, '$.homeFiles') IS NOT NULL ELSE 0 END AS home
      FROM runs WHERE namespace = '' ORDER BY name`;
    return runs
      .filter((run) =>
        runUnconverted(
          { folders: marked ? [] : runFolderNames(home, run.name), namesOwnHome: run.home === 1, holdsAgents: run.agents === 1 },
          marked,
        ),
      )
      .map((run) => run.name);
  });

/** How many runs a refusal names before it says how many more there are. */
const NAMED = 5;

/** The release that converts every run that is over, and the last migration it knows: it opens no database a later one migrated. */
const CONVERTS = 'v1.125.0';
const CONVERTS_SCHEMA = 36;

/**
 * The release that converts the runs of a database at the migration `file`, null where only the one that migrated it does.
 * @param file The last migration the store's database recorded.
 */
export const convertedBy = (file: number) => (file > CONVERTS_SCHEMA ? null : CONVERTS);

/**
 * What a store is refused with while it holds unconverted runs: how many, the first of them, and what to do, in order.
 * @param ids The runs' ids, at least one.
 * @param file The last migration the store's database recorded.
 */
export const unconvertedRefusal = (ids: readonly string[], file: number) => {
  const more = ids.length > NAMED ? ` and ${ids.length - NAMED} more` : '';
  return `the store still holds ${ids.length} ${ids.length === 1 ? 'run' : 'runs'} as an earlier release wrote them, which this release does not convert: ${ids.slice(0, NAMED).join(', ')}${more}. To convert them, ${installing(convertedBy(file))}, start its daemon and let it finish, then upgrade again. A run that is not over stays as it is until you cancel or delete it there. One still named after that has nothing left to convert: delete that run there. Nothing was changed.`;
};
