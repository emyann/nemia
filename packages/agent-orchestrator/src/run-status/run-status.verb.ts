/**
 * What the run controller records of the runs it reconciled: each run's listed object built as the list builds it (`objectOf`, off the
 * judgement the controller made of the run from its own reads, with its disk parts read now), the frame's parts laid on its status at the
 * pass's instant (`framedPartsOf`), made the run's observed status record (`observedRecordOf`) with its metadata, and handed to the
 * keyspace's writer (`runStatusesWritten`), which writes only what moved. A run it could not judge, or whose object does not build, is
 * recorded as left unjudged, its words and its state, so the lists serve it from the record too. The record of a run the store no longer
 * has is deleted. The controller is the record's only writer, `runStatusesPassed` being its pass for a harness: the runs' lists are
 * served from the status cache (`status-cache.verb.ts`) that follows what it writes. A program over the engine and the store's root.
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
import { summaryOf, unjudgedFields } from '../summary/summary.verb.ts';
import type { Judgement, UnjudgedStep } from '../summary/judgement.verb.ts';
import { observedRecordOf, stateOfRecord, type RecordMetadata, type StatusDoc } from './run-status.ts';
import { runStatusesWritten } from './run-status.store.ts';
import { caughtUp, RunStatusCache, statusSnapshot } from './status-cache.verb.ts';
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
      observed.set(run.id, {
        metadata: metadataOf(run),
        from: run.from ?? null,
        startedBy: run.startedBy ?? null,
        phase: unjudgedFields().phase,
        unjudged: { error, steps: [...steps], state: unjudgedStateOf(run) },
      });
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
 * One pass of the run controller over every run of the store, for a harness whose process runs none: each run judged now as the
 * controller judges it (`judgementsOf`, which advances nothing) and its status recorded (`runStatusesObserved`), the record of a run the
 * store no longer has deleted; then the process's own cache, where it keeps one, is brought up to them. A request never calls it: a list
 * only reads, and a test or an e2e world that plants runs where no controller runs takes this pass before it serves them. Answers the
 * ids of the runs whose status record moved: written, rewritten or deleted.
 * @param e The engine the runs are judged through.
 * @public
 */
export const runStatusesPassed = Effect.fn('runStatusesPassed')(function* (e: Engine) {
  const home = yield* StoreRoot;
  const door = (yield* RunDoor).runs;
  const ids = yield* door.ids();
  const live = new Set(ids);
  const runs = (yield* Effect.forEach(ids, (id) => door.find(RunId.read(id)))).filter((run) => run !== undefined);
  const was = new Map([...(yield* statusSnapshot()).entries].map(([id, entry]) => [id, entry.row.revision]));
  const gone = new Set([...was.keys()].filter((id) => !live.has(id)));
  const git = standingReader(yield* standingSnapshot());
  const judged = yield* judgementsOf(e, home, runs, git, () => runs);
  yield* runStatusesObserved(e, runs, judged.runs, Date.now(), gone);
  const cache = yield* RunStatusCache;
  if (cache !== undefined) yield* caughtUp(cache);
  const now = new Map([...(yield* statusSnapshot()).entries].map(([id, entry]) => [id, entry.row.revision]));
  return [...new Set([...was.keys(), ...now.keys()])].filter((id) => was.get(id) !== now.get(id)).sort() satisfies string[];
});
