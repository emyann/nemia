/**
 * A run's stats record: what the stats aggregate of a run whose tasks have all settled (`RunStatsRecord`), kept once at
 * `/registry/runstats/<id>` (`run-stats.store.ts`), written by the daemon's recording when the run comes to rest and answered by the stats
 * read in the shape this code reads (`RUN_STATS_VERSION`) with no journal opened: `statsSourceOf`, `recordingDue` and `migrationsDue`
 * decide,
 * as `contracts/run-stats.contract.ts` proves. Pure.
 */
import type { HeldShape, MigrationsDue, RecordingDue, StatsSourceOf } from '../../contracts/run-stats.contract.ts';
import type { RunMarker } from '../runs/run-keys.ts';
import type { RunFrozen } from './marks.ts';
import type { RunFact, RunKeys, TryFact } from './stats.ts';

/**
 * The shape of a run's stats record. A change of a fact's fields (`TryFact`, `RunFact`, `RunFrozen`) is a change of this number, and comes
 * with a migration of the records held (`RUN_STATS_MIGRATIONS`, `migrations.verb.ts`) that brings each to the new shape at the daemon's
 * start; `test` holds the field list beside it.
 */
export const RUN_STATS_VERSION = 3 as const;

/**
 * Which of a run's markers are a person's marks, left out of the stamp a stats record is written under: a label, a prune or an
 * assignment changes nothing the stats count, so it never sends a run back to its journals. Every other marker moves how a run goes
 * or ends.
 */
const STATS_LEFT_OUT_MARKERS = {
  labels: true,
  pruned: true,
  assignee: true,
  unassigned: true,
  cancelled: false,
  hold: false,
  unheld: false,
  refresh: false,
  released: false,
} as const satisfies Record<RunMarker, boolean>;

/** The markers of `STATS_LEFT_OUT_MARKERS` that are left out, as the Run door's stamp takes them (`runs.stamp`). */
export const STATS_LEAVING: ReadonlySet<RunMarker> = new Set(
  (Object.keys(STATS_LEFT_OUT_MARKERS) as RunMarker[]).filter((marker) => STATS_LEFT_OUT_MARKERS[marker]),
);

/**
 * A stamp the Run door's keyspace read joined (`label=revision;…`) of a record written before a person's marks were left out, without the
 * parts of the markers `STATS_LEFT_OUT_MARKERS` leaves out: what its record stands under now.
 * @param stamp The stamp of a record of a former version.
 */
export const formerFactsStamp = (stamp: string) =>
  stamp
    .split(';')
    .filter((part) => {
      const label = part.slice(0, Math.max(0, part.indexOf('=')));
      return !(label.startsWith('mark:') && STATS_LEAVING.has(label.slice('mark:'.length) as RunMarker));
    })
    .join(';');

/** What a run's facts have of its keys, each fact's own copy left out of the record. */
type Own = Pick<RunKeys, 'factory' | 'workflow' | 'repo'>;

/** The facts of one run, as `statsOf` takes them. */
export type RunStatsFacts = { frozen: RunFrozen; tries: TryFact[]; runs: RunFact[] };

/**
 * What the keyspace keeps of a run's stats: the stamp of the run's facts it was written under, the shape's `version`, the run's keys once,
 * whether a journal of the run did not read (`unreadable`, its facts then only what it froze), and its facts, each without the keys they
 * share. A person's marks, a run's labels among them, are read where they live, never kept here.
 */
export type RunStatsRecord = {
  version: number;
  stamp: string;
  keys: Own;
  unreadable: boolean;
  frozen: Omit<RunFrozen, keyof RunKeys>;
  tries: Array<Omit<TryFact, keyof RunKeys>>;
  runs: Array<Omit<RunFact, keyof RunKeys>>;
};

/** A fact without the keys its run gives every fact of it. */
const bare = <T extends RunKeys>({ run: _run, factory: _factory, workflow: _workflow, repo: _repo, ...rest }: T) => rest;

/**
 * The record of a run's facts.
 * @param stamp The stamp of the run's facts the facts were read under.
 * @param facts The run's facts, as `factsRead` gives them.
 */
export const recordOf = (stamp: string, facts: RunStatsFacts) =>
  ({
    version: RUN_STATS_VERSION,
    stamp,
    keys: { factory: facts.frozen.factory, workflow: facts.frozen.workflow, repo: facts.frozen.repo },
    unreadable: false,
    frozen: bare(facts.frozen),
    tries: facts.tries.map(bare),
    runs: facts.runs.map(bare),
  }) satisfies RunStatsRecord;

/**
 * A run's facts as the record holds them, the run's keys put back on each.
 * @param id The run's id.
 * @param record Its stats record.
 */
export const factsOfRecord = (id: string, record: RunStatsRecord) => {
  const keys = { run: id, ...record.keys };
  return {
    frozen: { ...record.frozen, ...keys },
    tries: record.tries.map((t) => ({ ...t, ...keys })),
    runs: record.runs.map((r) => ({ ...r, ...keys })),
  } satisfies RunStatsFacts;
};

/**
 * Whether a record is of a run finished and not merged: a run fact of it says its branches are not on their base, which a person's merge
 * changes with no write to the run's files.
 * @param record The run's stats record.
 */
export const unmergedOf = (record: RunStatsRecord) => record.runs.some((r) => r.merged === false);

/**
 * What a record holds of itself, as `statsSourceOf` reads it.
 * @param record The run's stats record.
 */
export const heldOf = (record: RunStatsRecord) =>
  ({ version: record.version, unmerged: unmergedOf(record) }) satisfies NonNullable<HeldShape>;

/**
 * The record of a run a journal of which did not read: what it froze alone, marked `unreadable`, so the stats name it as they name a run
 * they cannot read.
 * @param stamp The stamp of the run's facts it was written under.
 * @param frozen What the run froze, as `frozenOf` gives it.
 */
export const unreadableOf = (stamp: string, frozen: RunFrozen) =>
  ({ ...recordOf(stamp, { frozen, tries: [], runs: [] }), unreadable: true }) satisfies RunStatsRecord;

/**
 * What the stats read answers of a run, given the record held of it and the shape read now: what `contracts/run-stats.contract.ts` proves.
 * @param held What the keyspace holds of the run's record, null where none.
 * @param version The shape the code reads.
 */
export const statsSourceOf: StatsSourceOf = (held, version) => {
  if (held === null || held.version !== version) return 'none';
  return held.unmerged ? 'recordMergedNow' : 'record';
};

/**
 * Whether the recording reads a run at rest from its journals, as `contracts/run-stats.contract.ts` proves.
 * @param held The stamp and shape of the record held of the run, null where none.
 * @param stamp The stamp of the run's facts now.
 * @param version The shape the code writes.
 */
export const recordingDue: RecordingDue = (held, stamp, version) => held === null || held.version !== version || held.stamp !== stamp;

/**
 * The migrations that bring a record of `version` to the current shape, in order, as `contracts/run-stats.contract.ts` proves.
 * @param version The shape of the record held.
 * @param known The shapes a migration brings a record to, ascending.
 */
export const migrationsDue: MigrationsDue = (version, known) => known.filter((shape) => shape > version);
