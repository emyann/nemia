/**
 * The keyspace's records of the runs' stats (`/registry/runstats/<id>`, `run-stats.ts`) in the store `StoreRoot` names: what the stats
 * aggregate of a run whose tasks have all settled. Two writers only: the daemon's recording when a run comes to rest (`recordedOnce`), and
 * the migration at its start that brings a record of a former shape to the current one (`statsMigrated`), through `runStatsWritten`, one
 * transaction a run. The stats read only reads them: one run's by its key (`runStatsHeldOf`), the ids held by `runStatsIds`, every run's
 * at once only by a session's measure (`runStatsHeld`). A record points at its run's key, so the keyspace refuses a record of no run,
 * and the run's forgetting removes the record first.
 */
import { Effect, Option, Schema } from 'effect';
import { isObject } from 'effect/Predicate';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, KeyRefused, RECORD_CEILING } from '../keyspace/keyspace.store.ts';
import { recordDue } from '../observed/observed.ts';
import { RUNSTATS_PREFIX, runKey, runStatsKey } from '../runs/run-keys.ts';
import { runRow } from '../runs/rows.store.ts';
import { RUN_STATS_VERSION, type RunStatsRecord } from './run-stats.ts';

/** A value as the JSON it is, or none where it is no JSON. */
const unknownIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/**
 * The record `value` is, or null where it is no record of this code's shape: not JSON, not an object, of another version, or without a
 * field this version carries. A record of a former shape is read by `formerIn`, and brought to this one by a migration.
 * @param value The text of a record of `/registry/runstats/`.
 */
export const recordIn = (value: string) => {
  const read = formerIn(value);
  if (read === null || read.version !== RUN_STATS_VERSION || typeof read.unreadable !== 'boolean') return null;
  return read as unknown as RunStatsRecord;
};

/**
 * What every version of a stats record has of itself, read for a migration: the fields `recordIn` asks but for the ones a version added
 * or dropped, which a migration reads as what they were (`labels` of version 2, `unreadable` of version 3).
 */
export type FormerStats = {
  version: number;
  stamp: string;
  keys: Record<string, unknown>;
  frozen: Record<string, unknown>;
  tries: unknown[];
  runs: unknown[];
  labels?: unknown;
  unreadable?: unknown;
};

/**
 * The record `value` is of whatever version, or null where it is no record of any: not JSON, not an object, or without a field every
 * version has.
 * @param value The text of a record of `/registry/runstats/`.
 */
export const formerIn = (value: string) => {
  const decoded = unknownIn(value);
  if (Option.isNone(decoded)) return null;
  const read = decoded.value;
  if (!isObject(read) || typeof read['version'] !== 'number' || typeof read['stamp'] !== 'string') return null;
  if (!isObject(read['keys']) || !isObject(read['frozen']) || !Array.isArray(read['tries']) || !Array.isArray(read['runs'])) return null;
  return read as unknown as FormerStats;
};

/**
 * What the keyspace holds at a run's stats key: the record its text reads as, null where it reads as none (a record of an older shape),
 * the text, and the revision it is at, which a rewrite expects whatever the text reads as.
 */
export type StatsHeld = { readonly record: RunStatsRecord | null; readonly text: string; readonly revision: number };

/** A run's stats record as the keyspace holds it, its text read as a record. */
export type StatsRecordHeld = StatsHeld & { readonly record: RunStatsRecord };

/**
 * What the keyspace holds at one run's stats key (`StatsHeld`): undefined where nothing is held.
 * @param id The run's id.
 */
export const runStatsHeldOf = Effect.fn('runStatsHeldOf')(function* (id: string) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const got = yield* keyspace.get(runStatsKey(id));
  if (got === undefined) return undefined;
  return { record: recordIn(got.value), text: got.value, revision: got.revision } satisfies StatsHeld;
});

/** The id of every run the keyspace holds a stats record of, whatever its text reads as, with no record read. */
export const runStatsIds = Effect.fn('runStatsIds')(function* () {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const held = yield* keyspace.revisions(RUNSTATS_PREFIX);
  return [...held.keys()].map((key) => key.slice(RUNSTATS_PREFIX.length)).sort();
});

/** Every run's stats record the keyspace holds, by the run's id: a value that reads as no record is left out. */
export const runStatsHeld = Effect.fn('runStatsHeld')(function* () {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const { records } = yield* keyspace.list(RUNSTATS_PREFIX);
  const held = new Map<string, StatsRecordHeld>();
  for (const { key, value, revision } of records) {
    const record = recordIn(value);
    if (record !== null) held.set(key.slice(RUNSTATS_PREFIX.length), { record, text: value, revision });
  }
  return held;
});

/**
 * A run's stats record written where it differs from what the keyspace holds (`recordDue`), or deleted where `record` is null, in a
 * transaction of its own. A record over what a record holds (`RECORD_CEILING`) is left unwritten and named in the log, its run left out
 * of the stats; a write the keyspace refuses (another hand raced it, the run was forgotten meanwhile) is left as it is and named in the
 * log with its run and the refusal. A held text that reads as no record is rewritten at its revision. Answers whether it wrote.
 * @param id The run's id.
 * @param record What the run's stats are now, null where it is not final.
 * @param held What the keyspace holds of it, undefined where none.
 */
export const runStatsWritten = Effect.fn('runStatsWritten')(function* (
  id: string,
  record: RunStatsRecord | null,
  held: StatsHeld | undefined,
) {
  const home = yield* StoreRoot;
  const text = record === null ? null : JSON.stringify(record);
  if (text !== null && Buffer.byteLength(text) > RECORD_CEILING) {
    yield* Effect.logWarning(
      `the stats of run ${id} are larger than a record holds (${RECORD_CEILING} bytes): the run is left out of the stats`,
    );
    return false;
  }
  const due = recordDue(held?.text ?? null, text);
  if ('keep' in due) return false;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  return yield* keyspace
    .within((tx) =>
      Effect.gen(function* () {
        if (due.write !== 'delete' && (yield* runRow(tx, id)) === undefined)
          return yield* new KeyRefused({ refusal: 'dangling', key: runStatsKey(id), at: null, pointer: runKey(id) });
        return yield* tx.write(runStatsKey(id), { verb: due.write, expected: held?.revision ?? null, value: text ?? '', points: [] });
      }),
    )
    .pipe(
      Effect.as(true),
      Effect.catchTag('KeyRefused', (refused) =>
        Effect.logWarning(
          `the stats record of run ${id} was not written: the keyspace refused the ${due.write} (${refused.refusal}): the next recording tries it again`,
        ).pipe(Effect.annotateLogs({ run: id, refusal: refused.refusal }), Effect.as(false)),
      ),
    );
});
