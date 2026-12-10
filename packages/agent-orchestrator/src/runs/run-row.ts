/**
 * The pure decisions of a run's row in the `runs` table (contracts/run-write.contract.ts): what a write of one part of a run moves of
 * the row besides its revision (`runWriteMoves`), and the columns a run's record and the observed status the run controller wrote
 * become (`runRowColumns`, `statusColumns`). Pure.
 */
import type { RunPart, RunWriteMoves } from '../../contracts/run-write.contract.ts';
import { comparedText, fingerprintOf, stateOfDoc, type StatusDoc } from '../run-status/run-status.ts';
import type { Run } from '../record/record.ts';
import { runNamespace } from '../run-list/run-list.ts';

export type { RunPart } from '../../contracts/run-write.contract.ts';

/**
 * What a write of `part` moves of the run's row besides its revision: its stamp, the stamp of its facts, and whether it opens the run
 * again (proved by contracts/run-write.contract.ts).
 * @param part The part of the run the write changes.
 */
export const runWriteMoves: RunWriteMoves = (part) => {
  if (part === 'status') return { stamp: false, facts: false, opens: false };
  const person = part === 'labels' || part === 'pruned' || part === 'assignee' || part === 'unassigned';
  return { stamp: true, facts: !person, opens: true };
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

/** Every part of a run that a write names, as its closed union. */
export const RUN_PARTS = [
  'record',
  'ask',
  'said',
  'child',
  'status',
  'labels',
  'pruned',
  'assignee',
  'unassigned',
  'cancelled',
  'hold',
  'unheld',
  'refresh',
  'released',
] as const satisfies readonly RunPart[];
