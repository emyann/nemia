/**
 * What the daemon's pass records of the runs it judged: each run's listed object built as the list builds it (`objectsOf`, the informer's
 * kept core with its disk parts read now), the frame's parts laid on its status at the pass's instant (`framedPartsOf`), made the run's
 * observed status record (`observedRecordOf`) and handed to the keyspace's writer (`runStatusesWritten`), which writes only what moved. A
 * run that was finished when last observed is left as recorded (`statusKept`) while the informer holds the judgement it was observed on,
 * its record stands at the revision the pass left it at and the backstop has not passed: nothing of it is built, read or compared. A
 * run the pass left unjudged, or whose object does not build, is observed as none: its record is deleted and the lists judge it on demand.
 * A program over the engine, the informer and the store's root.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { runStatusKey } from '../runs/run-keys.ts';
import type { Run } from '../run.ts';
import type { Engine } from '../runtime-client.ts';
import { objectsOf } from '../run-list/run-list.verb.ts';
import { framed, framedPartsOf } from '../runlist/runlist.verb.ts';
import { keepStatus, keptStatus, type InformerMemo } from '../rest/informer.verb.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { summaryOf } from '../summary/summary.verb.ts';
import type { Judgement, JudgedOrWhy } from '../summary/judgement.verb.ts';
import { observedRecordOf, STATUS_BACKSTOP, stateOfRecord, statusKept, type StatusRecord } from './run-status.ts';
import { runStatusesWritten } from './run-status.store.ts';

/** Where the last line a session said is kept: a listed object reads none, so it holds nothing. */
const SAID = new Map<string, { cursor: string; line: string | null }>();

/**
 * Marks in the informer each observed status the write left at a revision, with the judgement it was built from.
 * @param informer The informer the marks are kept in.
 * @param observed The status observed of each run, by the run's id.
 * @param judgements The judgement each status was built from.
 * @param revisions The revision each written status is at.
 * @param now The instant the marks are made at, in epoch ms.
 */
const keptAfterWrite = (
  informer: InformerMemo,
  observed: ReadonlyMap<string, StatusRecord>,
  judgements: ReadonlyMap<string, Judgement>,
  revisions: ReadonlyMap<string, number>,
  now: number,
) => {
  for (const [id, record] of observed) {
    const revision = revisions.get(id);
    const judgement = judgements.get(id);
    if (revision !== undefined && judgement !== undefined)
      keepStatus(informer, id, judgement, { revision, at: now, finished: stateOfRecord(record) === 'finished' });
  }
};

/**
 * Every run of `runs` observed as the lists serve it, measured at `now`, and its status written where it differs from the record: only
 * these runs' records are read, and the record of a run `gone` names, or of a run of `runs` that is observed as none, is deleted.
 * @param e The engine the runs are judged through.
 * @param informer The informer the pass keeps each run's judgement and listed object in.
 * @param runs The runs reconciled, which the pass judged.
 * @param judged What the pass's informer holds of each of them: its judgement, or why it has none.
 * @param now The instant the frame is measured at, in epoch ms.
 * @param gone The runs the store no longer has, whose records are deleted.
 */
export const runStatusesObserved = Effect.fn('runStatusesObserved')(function* (
  e: Engine,
  informer: InformerMemo,
  runs: readonly Run[],
  judged: ReadonlyMap<string, JudgedOrWhy>,
  now: number,
  gone: ReadonlySet<string>,
) {
  const home = yield* StoreRoot;
  const git = standingReader(yield* standingSnapshot());
  const objectOf = objectsOf(e, { home, memo: informer, verify: false }, { memo: { said: SAID } }, false, git);
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const read = new Map(
    yield* Effect.forEach(runs, (run) =>
      Effect.map(keyspace.get(runStatusKey(run.id)), (record) => [runStatusKey(run.id), record] as const),
    ),
  );
  const revisions = new Map([...read].flatMap(([key, r]) => (r === undefined ? [] : [[key, r.revision] as const])));
  const observed = new Map<string, StatusRecord>();
  const judgements = new Map<string, Judgement>();
  const kept = new Set<string>();
  for (const run of runs) {
    const one = judged.get(run.id);
    if (one === undefined || 'unjudged' in one) continue;
    const mark = keptStatus(informer, run.id, one.judgement);
    const verdict = statusKept({
      finished: mark?.finished ?? false,
      sameJudgement: mark !== undefined,
      revisionHeld: mark !== undefined && revisions.get(runStatusKey(run.id)) === mark.revision,
      withinBackstop: mark !== undefined && now - mark.at < STATUS_BACKSTOP,
    });
    if (verdict === 'keep') {
      kept.add(run.id);
      continue;
    }
    const answer = yield* objectOf(run, one.judgement);
    if ('unjudged' in answer) continue;
    const { parts, growing } = framedPartsOf(summaryOf(one.judgement, home), one.judgement, now);
    observed.set(run.id, observedRecordOf(framed(answer, parts), now, growing));
    judgements.set(run.id, one.judgement);
  }
  const dropped = new Set(gone);
  for (const run of runs) if (!observed.has(run.id) && !kept.has(run.id)) dropped.add(run.id);
  const written = yield* runStatusesWritten(observed, kept, dropped, read);
  keptAfterWrite(informer, observed, judgements, written.revisions, now);
  return written.written;
});
