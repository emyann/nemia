/**
 * Where the stats take one run's facts from (agent-orchestrator, src/stats/run-stats.ts, `statsSourceOf`): the run's stats record
 * (`/registry/runstats/<id>`, what the stats aggregate of a run whose tasks have all settled, written once by the stats read), or a read of
 * its journals now. A record stands for the run only under the stamp it was recorded under (the revisions of the run's record, asks and
 * markers, `runs.stamps`) and in the shape the code reads (`version`): a retry, an answer, a label or a cancel moves the stamp, and a
 * record of another stamp or another shape is never answered. A run recorded as finished but not merged has its merge read again now
 * (`mergedRun`, off the tick's last reading of its branches), since a person's merge writes no record; the rest of its record is answered
 * as it is. Pure; asked once per run on each stats read, before any journal is opened.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What the keyspace holds of a run's stats record, as far as the choice reads it: the stamp it was recorded under, the version of its
 * shape, and whether it records a finished run that was not merged. Null where no record is held.
 */
export type HeldStats = { readonly stamp: string; readonly version: number; readonly unmerged: boolean } | null;

/**
 * Where a run's facts come from: its record as it is (`record`), its record with its merge read now (`recordMergedNow`), or its journals
 * read now (`read`), after which the record is written where the run's facts are final.
 */
export type StatsSource = 'record' | 'recordMergedNow' | 'read';

/** Whether `held` is a record of the run as it stands: recorded under `stamp`, in the shape of `version`. */
const stands = (held: HeldStats, stamp: string, version: number) => held !== null && held.stamp === stamp && held.version === version;

const statsSourceSpec = spec<(held: HeldStats, stamp: string, version: number) => StatsSource>({
  ensures: {
    readExactlyWhenNoRecordStands: {
      description: 'The journals are read exactly when no record of the run under its stamp and in the current shape is held',
      condition: ({ input: [held, stamp, version], output }) => (output === 'read') === !stands(held, stamp, version),
    },
    otherStampNeverAnswered: {
      description: 'A record recorded under another stamp than the run has now is never answered',
      condition: ({ input: [held, stamp], output }) => held === null || held.stamp === stamp || output === 'read',
    },
    otherShapeNeverAnswered: {
      description: 'A record of another shape than the code reads is never answered',
      condition: ({ input: [held, , version], output }) => held === null || held.version === version || output === 'read',
    },
    unmergedHasItsMergeReadNow: {
      description: 'A standing record of a finished run not merged is answered with its merge read now',
      condition: ({ input: [held, stamp, version], output }) =>
        !stands(held, stamp, version) || !held?.unmerged || output === 'recordMergedNow',
    },
    mergeReadOnlyWhenUnmerged: {
      description: 'A standing record that is not of an unmerged finished run is answered as it is',
      condition: ({ input: [held, stamp, version], output }) =>
        !stands(held, stamp, version) || Boolean(held?.unmerged) || output === 'record',
    },
  },
});

/** `statsSourceOf`'s type, which `src/stats/run-stats.ts` takes: asked by the stats read for each run the store stamps. */
export type StatsSourceOf = Implementation<typeof statsSourceSpec>;
