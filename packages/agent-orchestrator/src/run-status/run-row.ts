/**
 * The pure decisions of a run's row in the `runs` table (contracts/run-write.contract.ts): what a write of one part of a run moves of
 * the row besides its revision (`runWriteMoves`), and the columns a run's record and the observed status the run controller wrote
 * become (`runRowColumns`, `statusColumns`). Pure.
 *
 * It sits in `run-status/` rather than beside the Run door's stores in `runs/` (where design placed it) because `layout.test.ts` asks a
 * folder's pure decisions to sit with the folder that decides them: the columns are the observed status's (`statusColumns`) as much as the
 * record's, and `run-status.store.ts` reaches `runs/rows.store.ts` for the write, so the pure file in `runs/` would make the stores of
 * the two folders import each other's decisions as well as each other's writes. The door takes it through `run-status/index.ts`.
 */
import type { RunWriteMoves } from '../../contracts/run-write.contract.ts';
import { comparedText, fingerprintOf, stateOfDoc, type StatusDoc } from '../run-status/run-status.ts';
import type { Run } from '../record/record.ts';
import { runNamespace } from '../run-list/index.ts';

export type { RunPart } from '../../contracts/run-write.contract.ts';

/**
 * What a write of `part` moves of the run's row besides its revision: its stamp, whether it opens the run again, and the run's last
 * activity (proved by contracts/run-write.contract.ts).
 * @param part The part of the run the write changes.
 */
export const runWriteMoves: RunWriteMoves = (part) => {
  if (part === 'status' || part === 'teardown' || part === 'products') return { stamp: false, opens: false, activity: false };
  return { stamp: true, opens: true, activity: part !== 'pruned' && part !== 'letGo' && part !== 'duty' && part !== 'labels' };
};

/** A column's value as a write sets it. */
type Column = string | number | null;

/**
 * The columns of a run's row that its record says: the record's text, its factory's namespace, the card it was started from, the run
 * that started it and when it was made.
 * @param run The run's record, as it is written.
 * @param doc The record's text.
 */
export const runRowColumns = (run: Run, doc: string) =>
  ({
    doc,
    factory: run.factory ?? null,
    run_namespace: runNamespace(run.factory),
    card: run.from?.inbox ?? null,
    parent: run.startedBy?.run ?? null,
    created_at: run.createdAt,
  }) satisfies Record<string, Column>;

/**
 * The columns of a run's row that its observed status says: the record's text, the fingerprint it is compared by, and what a list
 * selects, counts and orders by without decoding it.
 * @param doc The observed status the controller wrote.
 */
export const statusColumns = (doc: StatusDoc) => {
  const judged = !('unjudged' in doc);
  const finishedAt = judged ? (doc.status.finishedAt ?? null) : null;
  const finished = Date.parse(finishedAt ?? doc.metadata.creationTimestamp);
  return {
    status: JSON.stringify(doc),
    fingerprint: fingerprintOf(comparedText(doc)),
    state: stateOfDoc(doc),
    outcome: judged ? (doc.status.outcome ?? null) : null,
    finished_ms: Number.isFinite(finished) ? finished : 0,
    phase: ('unjudged' in doc ? doc.phase : doc.status.phase) ?? null,
    unjudged: judged ? 0 : 1,
  } satisfies Record<string, Column>;
};
