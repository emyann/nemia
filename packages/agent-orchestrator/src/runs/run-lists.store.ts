/**
 * The Run door's reads that ask the `runs` table's columns alone: a run's stamp, every run's stamp, the runs open, the runs finished,
 * the ended runs whose teardown is due for a look, what the teardown sweep found unsaved, and every run there is.
 */
import { Effect, Option, Schema } from 'effect';
import { type RunOutcome, TEARDOWN_REASONS, TEARDOWN_STATES } from 'objects';
import type { RunDoorShape } from './runs.store.ts';
import { sweepKept } from './kept-runs.store.ts';
import { dutiesIn } from '../duty/index.ts';
import { DUTIES_OF, dutiesFrom } from './duties.store.ts';
import type { Held } from './marks.store.ts';
import { ENDED } from './ended.ts';
import { letGoIn, prunedIn } from '../record/record.store.ts';
import type { EndedRow, TeardownFound } from './run-asked.ts';

/** What the `teardown` column says of the run's transcripts. */
const TranscriptsIn = Schema.Struct({
  state: Schema.Literals(TEARDOWN_STATES),
  reason: Schema.NullOr(Schema.Literals(TEARDOWN_REASONS)),
  message: Schema.NullOr(Schema.String),
  dueAt: Schema.optionalKey(Schema.String),
  failures: Schema.optionalKey(Schema.Finite),
  bytes: Schema.optionalKey(Schema.Finite),
  announced: Schema.optionalKey(Schema.String),
  again: Schema.NullOr(Schema.Finite),
});

/** What the `teardown` column holds. */
const foundIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      state: Schema.Literals(TEARDOWN_STATES),
      reason: Schema.NullOr(Schema.Literals(TEARDOWN_REASONS)),
      at: Schema.String,
      message: Schema.NullOr(Schema.String),
      dueAt: Schema.optionalKey(Schema.String),
      failures: Schema.optionalKey(Schema.Finite),
      bytes: Schema.optionalKey(Schema.Finite),
      announced: Schema.optionalKey(Schema.String),
      transcripts: Schema.optionalKey(TranscriptsIn),
    }),
  ),
);

/** What the subselect of a run's transcripts answers. */
const transcriptsIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        session: Schema.String,
        task: Schema.NullOr(Schema.String),
        size: Schema.NullOr(Schema.Finite),
        there: Schema.Literals([0, 1]),
      }),
    ),
  ),
);

/**
 * What the last look of the teardown sweep found of a run, or null where it has not looked or the text does not read.
 * @param text The row's `teardown` column.
 */
export const teardownIn = (text: string | null) => {
  const found: TeardownFound | null = text === null ? null : Option.getOrNull(foundIn(text));
  return found;
};

/**
 * The names of the duties the run at `runs` was asked and has not done, as SQL rows: a setup's until the run ends, a teardown's until it
 * is done. What `status.owes` serves and its field selector selects by.
 */
const OWED = `SELECT d.name FROM run_duties AS d WHERE d.run = runs.name AND d.mark IN ('asked', 'failed') AND (d.phase = 'teardown' OR NOT COALESCE(${ENDED}, 0))`;

/** The runs that owe the duty its one parameter names, as SQL. */
export const OWES = `EXISTS (${OWED} AND d.name = ?)`;

/** The names of what a run owes, as one JSON text beside its row. */
export const OWES_OF = `(SELECT json_group_array(name) FROM (${OWED} ORDER BY d.rowid)) AS owes`;

/**
 * How long after its last activity an ended run whose row is still open is due for a look all the same, in milliseconds: something keeps it
 * from coming to rest (a hand-off its place refuses, a record that froze no steps), and what it holds is said rather than waited on.
 */
const RESTLESS = 60_000;

/** The columns an ended run is read by. */
const ENDED_COLUMNS = `name, stamp_revision AS stamp, outcome, open, hold IS NOT NULL AS held, cancelled IS NOT NULL AS cancelled,
  pruned IS NOT NULL AS pruned, COALESCE(active_ms, 0) AS active, teardown, run_namespace AS factory, ${DUTIES_OF},
  CASE WHEN json_valid(pruned) THEN pruned ->> '$.work' END IS NOT NULL AS working, pruned AS pruning, letGo, folders_not_before,
  (SELECT CASE WHEN COUNT(*) = COUNT(w.size) THEN COALESCE(SUM(w.size), 0) END FROM run_folders AS w
    WHERE w.run = runs.name AND w.run_created = runs.created_revision AND w.kind IN ('work', 'cache') AND w.state = 'there') AS work_bytes,
  (SELECT json_group_array(json_object('session', t.name, 'task', t.task, 'size', t.size, 'there', t.state = 'there')) FROM run_folders AS t
    WHERE t.run = runs.name AND t.run_created = runs.created_revision AND t.kind = 'transcript') AS transcripts`;

/** An ended run's row as `ENDED_COLUMNS` answers it. */
type EndedRead = {
  readonly name: string;
  readonly stamp: number;
  readonly outcome: RunOutcome | null;
  readonly open: number;
  readonly held: number;
  readonly cancelled: number;
  readonly pruned: number;
  readonly active: number;
  readonly teardown: string | null;
  readonly factory: string;
  readonly duties: string | null;
  readonly working: number;
  readonly pruning: string | null;
  readonly letGo: string | null;
  readonly folders_not_before: number | null;
  readonly work_bytes: number | null;
  readonly transcripts: string;
};

/** The row read as an ended run. */
const endedOf = (row: EndedRead) =>
  ({
    id: row.name,
    stamp: String(row.stamp),
    outcome: row.outcome,
    closed: row.open === 0,
    held: row.held === 1,
    cancelled: row.cancelled === 1,
    pruned: row.pruned === 1,
    activeAt: row.active,
    found: teardownIn(row.teardown),
    factory: row.factory,
    duties: dutiesIn({ duties: dutiesFrom(row.duties) }, 'teardown'),
    work: row.working === 1 && row.pruning !== null ? (prunedIn(row.pruning).work ?? null) : null,
    workBytes: row.work_bytes,
    transcripts: Option.getOrElse(transcriptsIn(row.transcripts), () => []).map((t) => ({ ...t, there: t.there === 1 })),
    letGo: row.letGo === null ? null : letGoIn(row.letGo),
    notBefore: row.folders_not_before,
  }) satisfies EndedRow;

/**
 * The Run door's reads the teardown sweep makes of the runs that have ended, from the keyspace read `held`.
 * @param held The keyspace a read reads, or none.
 */
const endedListsOf = (held: Held) =>
  ({
    ended: (ids) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined || ids.length === 0
          ? Effect.succeed([] as EndedRow[])
          : Effect.map(
              ks.rows.all<EndedRead>(
                `SELECT ${ENDED_COLUMNS} FROM runs WHERE namespace = '' AND name IN (SELECT value FROM json_each(?)) AND ${ENDED}`,
                [JSON.stringify(ids)],
              ),
              (rows) => rows.map(endedOf),
            ),
      ),
    teardownDue: (now, limit) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as EndedRow[])
          : Effect.map(
              ks.rows.all<EndedRead>(
                `SELECT ${ENDED_COLUMNS} FROM runs
                  WHERE teardown_due IS NOT NULL AND teardown_due <= ? AND ${ENDED} AND (open = 0 OR hold IS NOT NULL OR outcome = 'pruned' OR COALESCE(active_ms, 0) <= ?)
                  ORDER BY teardown_due, name LIMIT ?`,
                [now, now - RESTLESS, limit],
              ),
              (rows) => rows.map(endedOf),
            ),
      ),
  }) satisfies Pick<RunDoorShape['runs'], 'ended' | 'teardownDue'>;

/**
 * The Run door's reads of what the teardown of every ended run rests on and keeps, from the keyspace read `held`.
 * @param held The keyspace a read reads, or none.
 */
const keptListsOf = (held: Held) =>
  ({
    followed: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(
              ks.rows.all<{ readonly id: string }>(
                `SELECT DISTINCT a.value AS id FROM runs, json_each(CASE WHEN json_valid(doc) THEN doc ELSE '{}' END, '$.after') AS a
                  WHERE runs.namespace = '' AND runs.open = 1 AND NOT COALESCE(${ENDED}, 0)`,
                [],
              ),
              (rows) => rows.map((row) => row.id),
            ),
      ),
    pastDays: ({ factory, succeededBefore, failedBefore, transcriptsBefore }) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed({ runs: 0, bytes: 0 })
          : Effect.map(
              ks.rows.all<{ readonly runs: number; readonly bytes: number }>(
                `SELECT COUNT(DISTINCT runs.name) AS runs, COALESCE(SUM(f.size), 0) AS bytes FROM runs
                  JOIN run_folders AS f ON f.run = runs.name AND f.run_created = runs.created_revision AND f.state = 'there'
                  WHERE runs.namespace = '' AND runs.run_namespace = ? AND ${ENDED} AND (
                    (f.kind = 'transcript' AND COALESCE(active_ms, 0) <= ?)
                    OR (f.kind IN ('work', 'worktree') AND COALESCE(active_ms, 0) <=
                      CASE WHEN cancelled IS NULL AND outcome IN ('succeeded', 'undecided') THEN ? ELSE ? END))`,
                [factory, transcriptsBefore, succeededBefore, failedBefore],
              ),
              ([row]) => ({ runs: row?.runs ?? 0, bytes: row?.bytes ?? 0 }),
            ),
      ),
    announced: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed({ runs: 0, bytes: 0, first: null })
          : Effect.map(
              ks.rows.all<{ readonly runs: number; readonly bytes: number | null; readonly first: string | null }>(
                `SELECT COUNT(DISTINCT name) AS runs, SUM(bytes) AS bytes, MIN(due) AS first FROM (
                    SELECT name, teardown ->> '$.bytes' AS bytes, teardown ->> '$.dueAt' AS due FROM runs
                      WHERE namespace = '' AND teardown_due IS NOT NULL AND json_valid(teardown) AND teardown ->> '$.announced' IS NOT NULL
                      AND teardown ->> '$.dueAt' IS NOT NULL
                    UNION ALL
                    SELECT name, teardown ->> '$.transcripts.bytes', teardown ->> '$.transcripts.dueAt' FROM runs
                      WHERE namespace = '' AND teardown_due IS NOT NULL AND json_valid(teardown) AND teardown ->> '$.transcripts.announced' IS NOT NULL
                      AND teardown ->> '$.transcripts.dueAt' IS NOT NULL)`,
                [],
              ),
              ([row]) => ({ runs: row?.runs ?? 0, bytes: row?.bytes ?? 0, first: row?.first ?? null }),
            ),
      ),
    unsaved: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed({ runs: 0, bytes: 0 })
          : Effect.map(
              ks.rows.all<{ readonly runs: number; readonly bytes: number | null }>(
                `SELECT COUNT(*) AS runs, SUM(json_extract(teardown, '$.bytes')) AS bytes FROM runs
                  WHERE teardown_due IS NOT NULL AND json_extract(teardown, '$.reason') = 'Unsaved'`,
              ),
              (rows) => ({ runs: rows[0]?.runs ?? 0, bytes: rows[0]?.bytes ?? 0 }),
            ),
      ),
  }) satisfies Pick<RunDoorShape['runs'], 'followed' | 'pastDays' | 'announced' | 'unsaved'>;

/**
 * The Run door's reads of the run rows' stamps, which are open, which are finished and which there are, from the keyspace read `held`.
 * @param held The keyspace a read reads, or none.
 */
export function runListsOf(held: Held) {
  const lists: Pick<
    RunDoorShape['runs'],
    'stamp' | 'stamps' | 'opened' | 'finished' | 'ids' | 'ended' | 'teardownDue' | 'followed' | 'pastDays' | 'announced' | 'unsaved'
  > = {
    stamp: (id) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(undefined)
          : Effect.map(
              ks.rows.all<{ readonly stamp: number }>("SELECT stamp_revision AS stamp FROM runs WHERE namespace = '' AND name = ?", [id]),
              (rows) => (rows[0] === undefined ? undefined : String(rows[0].stamp)),
            ),
      ),
    stamps: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(new Map<string, string>())
          : Effect.map(
              ks.rows.all<{ readonly name: string; readonly stamp: number }>(
                "SELECT name, stamp_revision AS stamp FROM runs WHERE namespace = ''",
              ),
              (rows) => {
                sweepKept(
                  ks,
                  rows.map((row) => row.name),
                );
                return new Map(rows.map((row) => [row.name, String(row.stamp)]));
              },
            ),
      ),
    opened: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>('SELECT name FROM runs WHERE open = 1 ORDER BY name'), (rows) =>
              rows.map((row) => row.name),
            ),
      ),
    finished: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>("SELECT name FROM runs WHERE state = 'finished' ORDER BY name"), (rows) =>
              rows.map((row) => row.name),
            ),
      ),
    ...endedListsOf(held),
    ...keptListsOf(held),
    ids: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>("SELECT name FROM runs WHERE namespace = '' ORDER BY name"), (rows) =>
              rows.map((row) => row.name),
            ),
      ),
  };
  return lists;
}
