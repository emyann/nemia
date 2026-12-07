/**
 * What the run controller records of the runs it reconciled: each run's listed object built as the list builds it (`objectOf`, off the
 * judgement the controller made of the run from its own reads, with its disk parts read now), the frame's parts laid on its status at the
 * pass's instant (`framedPartsOf`), made the run's observed status record (`observedRecordOf`) with its metadata, and handed to the
 * keyspace's writer (`runStatusesWritten`), which writes only what moved. A run it could not judge, or whose object does not build, is
 * recorded as left unjudged, its words and its state, so the lists serve it from the record too. The record of a run the store no longer
 * has is deleted. This controller is the record's only writer, whatever the process: the runs' lists are served from the status cache
 * (`status-cache.store.ts`) that follows what it writes. A program over the engine and the store's root.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { runStatusKey } from '../runs/run-keys.ts';
import type { Run } from '../run.ts';
import type { Engine } from '../runtime-client.ts';
import { diskPartsOf, runMetadataOf, runObjectCore, withDiskParts } from '../object/run.verb.ts';
import { runReadingOf, stepsReadingOf } from '../object/read.verb.ts';
import { framed, framedPartsOf, unjudgedStateOf } from '../runlist/runlist.verb.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { folderReader } from '../summary/reads.verb.ts';
import { summaryOf } from '../summary/summary.verb.ts';
import type { Judgement, UnjudgedStep } from '../summary/judgement.verb.ts';
import { observedRecordOf, stateOfRecord, type RecordMetadata, type StatusDoc } from './run-status.ts';
import { runStatusesWritten } from './run-status.store.ts';
import { caughtUp, RunStatusCache, statusCacheIsControlled, statusSnapshot } from './status-cache.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { judgementsOf } from '../summary/judgement.verb.ts';

/** Where the last line a session said is kept: a listed object reads none, so it holds nothing. */
const SAID = new Map<string, { cursor: string; line: string | null }>();

/** What the controller made of a run: its judgement, or why it has none and each step's word. */
export type Judged = { readonly judgement: Judgement } | { readonly unjudged: string; readonly steps: readonly UnjudgedStep[] };

/**
 * The metadata a record keeps of `run`.
 * @param run The run's record.
 */
const metadataOf = (run: Run) => {
  const { name, namespace, creationTimestamp, labels } = runMetadataOf(run);
  return { name, namespace, creationTimestamp, labels } satisfies RecordMetadata;
};

/**
 * Every run of `runs` observed as the lists serve it, measured at `now`, and its status written where it differs from the record: only
 * these runs' records are read, and the record of a run `gone` names is deleted.
 * @param e The engine the runs are judged through.
 * @param runs The runs reconciled, which the controller judged.
 * @param judged What the controller made of each of them: its judgement, or why it has none.
 * @param now The instant the frame is measured at, in epoch ms.
 * @param gone The runs the store no longer has, whose records are deleted.
 */
export const runStatusesObserved = Effect.fn('runStatusesObserved')(function* (
  e: Engine,
  runs: readonly Run[],
  judged: ReadonlyMap<string, Judged>,
  now: number,
  gone: ReadonlySet<string>,
) {
  const home = yield* StoreRoot;
  const git = standingReader(yield* standingSnapshot());
  const folders = folderReader(home);
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const read = new Map(
    yield* Effect.forEach(runs, (run) =>
      Effect.map(keyspace.get(runStatusKey(run.id)), (record) => [runStatusKey(run.id), record] as const),
    ),
  );
  const observed = new Map<string, StatusDoc>();
  const finished = new Set<string>();
  for (const run of runs) {
    const one = judged.get(run.id);
    if (one === undefined) continue;
    const left = (error: string, steps: readonly UnjudgedStep[]) =>
      observed.set(run.id, { metadata: metadataOf(run), unjudged: { error, steps: [...steps], state: unjudgedStateOf(run) } });
    if ('unjudged' in one) {
      left(one.unjudged, one.steps);
      continue;
    }
    const steps = yield* stepsReadingOf(e, home, run, one, yield* folders(run), git);
    if ('unjudged' in steps) {
      left(steps.unjudged, steps.steps);
      continue;
    }
    const core = yield* runObjectCore(run, runReadingOf(steps), { said: SAID, listed: true });
    const answer = withDiskParts(core, diskPartsOf(run, home, yield* folders(run), true));
    const { parts, growing } = framedPartsOf(summaryOf(one.judgement, home), one.judgement, now);
    const record = observedRecordOf(framed(answer, parts), now, growing);
    observed.set(run.id, record);
    if (stateOfRecord(record) === 'finished') finished.add(run.id);
  }
  yield* runStatusesWritten(observed, gone, read);
  return finished;
});

/**
 * The statuses of a process that runs no run controller, brought to what a list of it should show: each run with no record, or whose
 * record says it is not finished, judged now as the controller judges it (`judgementsOf`, which advances nothing) and recorded
 * (`runStatusesObserved`), and the record of a run the store no longer has deleted; then the cache is brought up to them. A finished
 * run is never judged again here, so a store of many finished runs costs what its unfinished ones do. A process that runs the controller
 * (`statusCacheControlled`) does nothing: its controller writes the records, and the same judgement of the same run is the same record,
 * so a viewer beside a controller moves no revision the controller would not.
 * @param e The engine the runs are judged through.
 */
export const runStatusesViewed = Effect.fn('runStatusesViewed')(function* (e: Engine) {
  if (yield* statusCacheIsControlled()) return;
  const home = yield* StoreRoot;
  const door = (yield* RunDoor).runs;
  const { entries } = yield* statusSnapshot();
  const ids = yield* door.ids();
  const live = new Set(ids);
  const due = ids.filter((id) => entries.get(id)?.row.state !== 'finished');
  const gone = new Set([...entries.keys()].filter((id) => !live.has(id)));
  if (due.length === 0 && gone.size === 0) return;
  const runs = (yield* Effect.forEach(due, (id) => door.find(RunId.read(id)))).filter((run) => run !== undefined);
  const git = standingReader(yield* standingSnapshot());
  const judged = yield* judgementsOf(e, home, runs, git, () => runs);
  yield* runStatusesObserved(e, runs, judged.runs, Date.now(), gone);
  const cache = yield* RunStatusCache;
  if (cache !== undefined) yield* caughtUp(cache);
});
