/**
 * The migration of the stats records the keyspace holds (`/registry/runstats/<id>`): a change of a record's shape
 * (`RUN_STATS_VERSION`) is a
 * migration in `RUN_STATS_MIGRATIONS`, run at the daemon's start (`statsMigrated`, in `up`, before anything reads the records), in order,
 * once for each record: the `version` a record carries is the ledger, as the keyspace's own table keeps its migrations
 * (`KEYSPACE_MIGRATIONS`, which change the table and never the records it holds). A migration reads the record and the places the new
 * field lives (`reads: 'record'`: a run record, a mark, a key), and names the journals (`reads: 'journals'`) only for a field that truly
 * comes from them. A verb over the Run door and, for a journals migration, the engine.
 */
import { Effect } from 'effect';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { runStatusesHeld } from '../run-status/run-status.store.ts';
import { EngineService } from '../runtime-client.ts';
import { viewedOnce } from '../views/views.verb.ts';
import { formerFactsStamp, migrationsDue, RUN_STATS_VERSION, STATS_LEAVING } from './run-stats.ts';
import { formerIn, runStatsHeldOf, runStatsIds, runStatsWritten, type FormerStats } from './run-stats.store.ts';
import type { RunStatsRecord } from './run-stats.ts';
import { statsRecordOf } from './recording.verb.ts';

/**
 * One migration of a stats record, to the shape its number in `RUN_STATS_MIGRATIONS` names: `reads: 'record'`, a record of the shape
 * before it brought to the shape after, from the record and what the run keeps elsewhere, answering null where the record is to be
 * deleted; or `reads: 'journals'`, the record made again from the run's journals, for a field that comes from nowhere else.
 */
export type StatsMigration =
  | { readonly reads: 'record'; readonly up: (former: FormerStats, id: string) => Effect.Effect<FormerStats | null> }
  | { readonly reads: 'journals' };

/**
 * The migrations of the stats records, by the shape each brings a record to. A new shape is a new row: the type holds a row for
 * `RUN_STATS_VERSION`, so a version raised with no migration does not compile. Shape 3 brings a record of version 1 or 2 to the
 * current one:
 * the labels it copied are dropped (a person's labels are read where they live), `unreadable` is false (a record was written only of a run
 * whose journals read), the stamp keeps no person's mark, and a partial record of a run not final is deleted.
 */
export const RUN_STATS_MIGRATIONS = {
  3: {
    reads: 'record',
    up: (former) =>
      Effect.succeed(
        former.stamp.startsWith('partial:')
          ? null
          : {
              version: 3,
              stamp: formerFactsStamp(former.stamp),
              keys: former.keys,
              unreadable: false,
              frozen: former.frozen,
              tries: former.tries,
              runs: former.runs,
            },
      ),
  },
} as const satisfies Record<typeof RUN_STATS_VERSION, StatsMigration> & Record<number, StatsMigration>;

/** The run `id` read again from its journals, as the recording reads it: its record at the current shape, null where it gives none now. */
const rerecorded = Effect.fnUntraced(function* (id: string) {
  const door = (yield* RunDoor).runs;
  const stamp = yield* door.stamp(RunId.read(id), { leaving: STATS_LEAVING });
  if (stamp === undefined) return null;
  const over = (yield* runStatusesHeld([id])).get(id)?.record.status.state === 'finished';
  return yield* statsRecordOf(viewedOnce(yield* EngineService), id, over, stamp);
});

/**
 * The record `id` holds, brought through each migration `migrationsDue` names for its version, each stamping the version it brings it to,
 * and written at the revision read (or deleted where a migration answers null): what became of it, `current` where it needed none, `newer`
 * where it is of a newer version than any known, `unread` where its text is no record of any version, `refused` where its write was
 * not made (raced, forgotten meanwhile, or over a record's ceiling).
 * @param migrations The migrations by the shape each brings a record to.
 * @param known The shapes `migrations` bring a record to, ascending.
 * @param id The run's id.
 */
const migratedOne = Effect.fnUntraced(function* (
  migrations: Readonly<Record<number, StatsMigration>>,
  known: readonly number[],
  id: string,
) {
  const held = yield* runStatsHeldOf(id);
  const former = held === undefined ? null : formerIn(held.text);
  if (held === undefined || former === null) return 'unread' as const;
  const due = migrationsDue(former.version, known);
  if (!due.length) return former.version > (known.at(-1) ?? 0) ? ('newer' as const) : ('current' as const);
  let record: FormerStats | null = former;
  for (const shape of due) {
    const migration = migrations[shape];
    if (record === null || migration === undefined) break;
    const next: FormerStats | RunStatsRecord | null =
      migration.reads === 'record' ? yield* migration.up(record, id) : yield* rerecorded(id);
    record = next === null ? null : { ...next, version: shape };
  }
  const wrote = yield* runStatsWritten(id, record as RunStatsRecord | null, held);
  if (!wrote) return 'refused' as const;
  return record === null ? ('deleted' as const) : ('migrated' as const);
});

/**
 * Every stats record held brought to the current shape: each one at a time, in id order (`migratedOne`). A record already at the newest
 * shape is left as it is, so each migration runs once for each record; a record of a newer version than any known, or that reads as no
 * record, is left as it is and counted in the log. Answers how many it wrote.
 * @param migrations The migrations by the shape each brings a record to, in `RUN_STATS_MIGRATIONS`' shape.
 */
export const statsMigrated = Effect.fn('statsMigrated')(function* (
  migrations: Readonly<Record<number, StatsMigration>> = RUN_STATS_MIGRATIONS,
) {
  const known = Object.keys(migrations)
    .map(Number)
    .sort((a, b) => a - b);
  const counts = { migrated: 0, deleted: 0, newer: 0, unread: 0, refused: 0, current: 0 };
  for (const id of yield* runStatsIds()) counts[yield* migratedOne(migrations, known, id)] += 1;
  if (counts.migrated + counts.deleted + counts.newer + counts.unread + counts.refused > 0)
    yield* Effect.logInfo(
      `stats records: ${counts.migrated} brought to the current shape, ${counts.deleted} deleted, ${counts.newer} of a newer shape left, ${counts.unread} unreadable left, ${counts.refused} not written (left as they were, owed to the next start)`,
    );
  return counts.migrated + counts.deleted;
});
