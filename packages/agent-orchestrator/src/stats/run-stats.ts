/**
 * A run's stats record: what the stats aggregate of a run whose tasks have all settled (`RunStatsRecord`), kept once at
 * `/registry/runstats/<id>` (`run-stats.store.ts`) so a stats read answers it without opening a journal. A record answers only under the
 * stamp of the run's files it was recorded under and in the shape this code reads (`RUN_STATS_VERSION`); `statsSourceOf` says which, as
 * `contracts/run-stats.contract.ts` proves. Pure.
 */
import type { HeldStats, StatsSourceOf } from '../../contracts/run-stats.contract.ts';
import type { Labels } from '../labels/labels.ts';
import type { RunFrozen } from './marks.ts';
import type { RunFact, RunKeys, TryFact } from './stats.ts';

/**
 * The shape of a run's stats record. A change of a fact's fields (`TryFact`, `RunFact`, `RunFrozen`) is a change of this number, so a
 * record of the former shape is read again and rewritten (`statsSourceOf`); `test` holds the field list beside it.
 */
export const RUN_STATS_VERSION = 2;

/** The start of the stamp of a partial record, which no run's stamp starts with. */
const PARTIAL = 'partial:';

/** What a run's facts have of its keys, each fact's own copy left out of the record. */
type Own = Pick<RunKeys, 'factory' | 'workflow' | 'repo'>;

/** The facts of one run, as `statsOf` takes them. */
export type RunStatsFacts = { frozen: RunFrozen; tries: TryFact[]; runs: RunFact[] };

/**
 * What the keyspace keeps of a run's stats: the stamp of its files it was recorded under, the shape's `version`, the run's keys once, the
 * labels a person put on it (`labels`, so a selector is judged with no read of the run), and its facts, each without the keys they share.
 */
export type RunStatsRecord = {
  version: number;
  stamp: string;
  keys: Own;
  labels: Labels;
  frozen: Omit<RunFrozen, keyof RunKeys>;
  tries: Array<Omit<TryFact, keyof RunKeys>>;
  runs: Array<Omit<RunFact, keyof RunKeys>>;
};

/** A fact without the keys its run gives every fact of it. */
const bare = <T extends RunKeys>({ run: _run, factory: _factory, workflow: _workflow, repo: _repo, ...rest }: T) => rest;

/**
 * The record of a run's facts.
 * @param stamp The stamp of the run's files the facts were read under.
 * @param facts The run's facts, as `factsRead` gives them.
 * @param labels The labels a person put on the run, `{}` where it has none.
 */
export const recordOf = (stamp: string, facts: RunStatsFacts, labels: Labels) =>
  ({
    version: RUN_STATS_VERSION,
    stamp,
    keys: { factory: facts.frozen.factory, workflow: facts.frozen.workflow, repo: facts.frozen.repo },
    labels,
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
 * The record of a run whose facts are not final yet, that holds what it froze alone: its stamp is `partial:` and the `key` of what the
 * frozen items were read from, which no run's stamp is, so it is never answered (`statsSourceOf`), and the read that finds it takes
 * `frozen` from it, where its key is still the run's, rather than hash the run's rendered skills again.
 * @param frozen What the run froze, as `frozenOf` gives it.
 * @param key What `frozen` was read from (`frozenKey`): the steps and pins the run's record holds.
 * @param labels The labels a person put on the run.
 */
export const partialOf = (frozen: RunFrozen, key: string, labels: Labels) =>
  recordOf(`${PARTIAL}${key}`, { frozen, tries: [], runs: [] }, labels);

/**
 * Whether a record holds what a run froze alone (`partialOf`).
 * @param record The run's stats record.
 */
export const isPartial = (record: RunStatsRecord) => record.stamp.startsWith(PARTIAL);

/**
 * The key a partial record was made under, or null for a record that is not one.
 * @param record The run's stats record.
 */
export const partialKeyOf = (record: RunStatsRecord) => (isPartial(record) ? record.stamp.slice(PARTIAL.length) : null);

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
  ({ stamp: record.stamp, version: record.version, unmerged: unmergedOf(record) }) satisfies HeldStats;

/**
 * Where a run's facts come from, given the record held of it, the stamp of its files and the shape read now: what
 * `contracts/run-stats.contract.ts` proves.
 * @param held What the keyspace holds of the run's record, null where none.
 * @param stamp The stamp of the run's files now.
 * @param version The shape the code reads.
 */
export const statsSourceOf: StatsSourceOf = (held, stamp, version) => {
  if (held === null || held.stamp !== stamp || held.version !== version) return 'read';
  return held.unmerged ? 'recordMergedNow' : 'record';
};
