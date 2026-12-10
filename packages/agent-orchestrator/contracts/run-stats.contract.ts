/**
 * A run's stats record (agent-orchestrator, src/stats/run-stats.ts): what the stats aggregate of a run that came to rest, written by the
 * daemon's recording when the run finishes (`recordedOnce`), and only then are its journals read for the stats. Three decisions, each pure:
 *
 * - `statsSourceOf`: what the stats read answers of one run from the record the keyspace holds. The read only reads: it never opens a
 *   journal and never writes. A run with no record of the shape the code reads is not counted yet; a record of a finished run that was not
 *   merged has its merge read now (`mergedRun`, off the tick's last reading of its branches), since a person's merge writes no record. No
 *   stamp is asked: a person's mark (a label, a prune) never stops a record being answered.
 * - `recordingDue`: whether the recording reads a run at rest from its journals: exactly when no record of the current shape stands under
 *   the stamp of the run's facts (its record, asks and the markers that are inputs of its facts, a person's marks left out).
 * - `migrationsDue`: which of the known migrations bring a held record of an older shape to the current one, each in order, once: every
 *   known shape newer than the record's, and none other.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the stats read takes of a held record: the version of its shape, and whether it records a finished run that was not merged. */
export type HeldShape = { readonly version: number; readonly unmerged: boolean } | null;

/**
 * What the stats read answers of a run: its record as it is (`record`), its record with its merge read now (`recordMergedNow`), or
 * nothing yet (`none`), the run left out of the stats until a record of the current shape is written.
 */
export type StatsSource = 'record' | 'recordMergedNow' | 'none';

/** Whether `held` is a record of the shape the code reads. */
const ofShape = (held: HeldShape, version: number) => held !== null && held.version === version;

const statsSourceSpec = spec<(held: HeldShape, version: number) => StatsSource>({
  ensures: {
    noneExactlyWhenNoRecordOfTheShape: {
      description: 'A run is left out exactly when no record of the shape the code reads is held of it',
      condition: ({ input: [held, version], output }) => (output === 'none') === !ofShape(held, version),
    },
    otherShapeNeverAnswered: {
      description: 'A record of another shape than the code reads is never answered',
      condition: ({ input: [held, version], output }) => held === null || held.version === version || output === 'none',
    },
    unmergedHasItsMergeReadNow: {
      description: 'A record of a finished run not merged is answered with its merge read now',
      condition: ({ input: [held, version], output }) => !ofShape(held, version) || !held?.unmerged || output === 'recordMergedNow',
    },
    mergedAnsweredAsItIs: {
      description: 'A record that is not of an unmerged finished run is answered as it is',
      condition: ({ input: [held, version], output }) => !ofShape(held, version) || Boolean(held?.unmerged) || output === 'record',
    },
  },
});

/** `statsSourceOf`'s type, which `src/stats/run-stats.ts` takes: asked by the stats read for each run that holds a record. */
export type StatsSourceOf = Implementation<typeof statsSourceSpec>;

/** What the recording takes of a held record: the stamp of the run's facts it was written under, and the version of its shape. */
export type HeldStamp = { readonly stamp: string; readonly version: number } | null;

const recordingDueSpec = spec<(held: HeldStamp, stamp: string, version: number) => boolean>({
  ensures: {
    noRecordIsDue: {
      description: 'A run at rest that holds no record is read from its journals',
      condition: ({ input: [held], output }) => held !== null || output,
    },
    anotherShapeIsDue: {
      description: 'A run whose record is of another shape than the code writes is read from its journals',
      condition: ({ input: [held, , version], output }) => held === null || held.version === version || output,
    },
    anotherStampIsDue: {
      description: 'A run whose facts changed since its record was written (a retry, an answer, a cancel) is read from its journals',
      condition: ({ input: [held, stamp], output }) => held === null || held.stamp === stamp || output,
    },
    aStandingRecordIsNotDue: {
      description: "A record of the current shape under the stamp of the run's facts now spares the run's journals",
      condition: ({ input: [held, stamp, version], output }) =>
        held === null || held.stamp !== stamp || held.version !== version || !output,
    },
  },
});

/** `recordingDue`'s type, which `src/stats/run-stats.ts` takes: asked by the recording of each run at rest not tried at its stamp. */
export type RecordingDue = Implementation<typeof recordingDueSpec>;

/** Whether every version of `known` is lower than the one after it. */
const ascending = (known: readonly number[]) => known.every((v, i) => known.slice(0, i).every((u) => u < v));

const migrationsDueSpec = spec<(version: number, known: readonly number[]) => readonly number[]>({
  requires: ({ input: [version, known] }) => version === version && known.every((v) => v === v) && ascending(known),
  ensures: {
    eachDueIsNewer: {
      description: 'Every migration due brings the record past its shape: none is run again on a record it already brought',
      condition: ({ input: [version], output }) => output.every((v) => v > version),
    },
    noneSkipped: {
      description: 'Every known shape newer than the record is due: none is skipped on the way to the current one',
      condition: ({ input: [version, known], output }) => known.every((v) => v <= version || output.some((x) => x === v)),
    },
    onlyKnown: {
      description: 'Only a known migration is due',
      condition: ({ input: [, known], output }) => output.every((v) => known.some((x) => x === v)),
    },
    inOrder: {
      description: 'The migrations due run in the order of the shapes they bring the record to',
      condition: ({ output }) => ascending(output),
    },
  },
});

/** `migrationsDue`'s type, which `src/stats/run-stats.ts` takes: asked by the daemon's start for each held record. */
export type MigrationsDue = Implementation<typeof migrationsDueSpec>;
