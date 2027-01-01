/**
 * What the pass reads of a gate that asks a yes for files (`readGateFiles`): the files its run's branch changed, asked of the place
 * (`changed`), which are still owed a yes and which are only shown as not accepted, kept on the gated step's record. A verb: it asks the
 * place.
 */
import { Effect } from 'effect';
import type { FileAt } from '../../contracts/gate-files.contract.ts';
import { matches } from '../branches/index.ts';
import { PlaceService } from '../place/place.store.ts';
import { unansweredWords } from '../place/place.ts';
import { isRepositoryRun, type Run, type StepRecord } from '../record/record.ts';
import { ownStatus } from '../status/status.ts';
import { satisfiesAfter } from '../step-meaning/step-meaning.ts';
import type { StepSpec } from '../step/step.ts';
import type { RunRead } from '../tick/told.verb.ts';
import { approvalsOf, dropApprovals } from '../wait-point/wait-point.ts';
import {
  approvalOutrun,
  approvalsKept,
  declinedOf,
  filesOwed,
  filesReadOf,
  filesUnasked,
  gateBranchOf,
  unaskedKept,
} from './gate-files.ts';

/** What a gate asks about, as one word the record keeps: a workflow refreshed to others is read again. */
const askedOf = ({ gateFiles }: StepSpec) => JSON.stringify([gateFiles?.paths ?? [], gateFiles?.changes ?? [], gateFiles?.added ?? []]);

/** The steps of a run whose gate asks about files and whose task did its own work, each with that task. */
const gatesReady = (run: Run, r: RunRead) =>
  r.steps.flatMap((step) => {
    const record = run.steps[step.name];
    if (step.gateFiles === undefined || !record?.taskId) return [];
    const own = ownStatus(step, run, r.phaseOf, r.signedOff, r.asked, r.steps, r.spendOf);
    return satisfiesAfter(own) ? [{ step, files: step.gateFiles, record, taskId: record.taskId }] : [];
  });

/** A step's record whose files the place did not answer: nothing read, and why, so its gate holds until a pass reads them. */
const unreadRecord = ({ gateFiles: _, ...record }: StepRecord, taskId: string, message: string) =>
  ({ ...record, gateFilesUnread: { taskId, message } }) satisfies StepRecord as StepRecord;

/** A step's record with what was read of its files. */
const readRecord = ({ gateFilesUnread: _, ...record }: StepRecord, gateFiles: NonNullable<StepRecord['gateFiles']>) =>
  ({ ...record, gateFiles }) satisfies StepRecord as StepRecord;

/**
 * Whether a branch is known to be where it was read: at that commit, or gone. Tips the place did not answer say nothing of it, and the
 * files are asked of the place again, which answers them or holds the gate.
 */
const tipStands = (tips: Readonly<Record<string, string>> | undefined, branch: string, head: string) =>
  tips !== undefined && (tips[branch] === undefined || tips[branch] === head);

/** The files of the branch of one gate, as the place answers them, or why it does not. */
const branchRead = Effect.fnUntraced(function* (run: Run, branch: string | undefined) {
  if (!isRepositoryRun(run) || branch === undefined) return { failed: 'the step has no branch of the run to read' };
  const place = yield* PlaceService;
  const onto = branch === run.branch ? run.baseRef : run.branch;
  const outcome = yield* place.ask('changed', { repo: run.repo, onto, branch });
  if ('answer' in outcome) return { read: outcome.answer };
  return { failed: unansweredWords(outcome) };
});

/** The approvals of a run that no longer cover the files their gate lists, taken off it: the files they accepted stay on their steps. */
function outrunDropped(run: Run) {
  const spent = approvalsOf(run).filter((approval) => approvalOutrun(run, approval));
  if (spent.length === 0) return false;
  run.steps = { ...approvalsKept(run, spent) };
  dropApprovals(run, (approval) => spent.includes(approval));
  return true;
}

/**
 * Read the files of each gate of `run` that asks about them, once its step did its own work: where no pass read them for the step's
 * task, and again where the branch's tip is no longer the commit last read, or could not be read. What is still owed a
 * yes is kept on the step's record, with the files only shown as not accepted, and an
 * approval that no longer covers it is over, the files it accepted kept. Where the place does not answer, the gate holds and says why,
 * and the next pass asks again. Changes `run` in place, and answers the notes to say and whether anything changed.
 * @param run The run's record, as the pass holds it.
 * @param r The pass's one read of the run.
 * @param heads Where the branches are now, by name.
 */
export const readGateFiles = Effect.fnUntraced(function* (run: Run, r: RunRead, heads: () => Readonly<Record<string, string>> | undefined) {
  const notes: string[] = [];
  let wrote = false;
  for (const { step, files, record, taskId } of gatesReady(run, r)) {
    const branch = gateBranchOf(r.steps, run, step);
    const had = filesReadOf(record);
    const asked = askedOf(step);
    const kept = had?.asked === asked ? had : undefined;
    if (kept !== undefined && branch !== undefined && tipStands(heads(), branch, kept.head)) continue;
    const { read, failed } = yield* branchRead(run, branch);
    if (read === undefined) {
      const message = `The files ${branch ?? step.name} changed could not be read, so the gate of ${step.name} holds: ${failed}. The next pass asks again.`;
      notes.push(`${step.name}: ${message}`);
      wrote ||= had !== undefined || record.gateFilesUnread?.taskId !== taskId || record.gateFilesUnread.message !== message;
      run.steps[step.name] = unreadRecord(record, taskId, message);
      dropApprovals(run, (approval) => approval.step === step.name);
      continue;
    }
    if (kept !== undefined && read.tip === kept.head && read.base === kept.base) continue;
    const changed = read.files.map((f) => ({ ...f, named: matches(f.path, files.paths), namedAdded: matches(f.path, files.added ?? []) }));
    const accepted: readonly FileAt[] = record.filesAccepted ?? [];
    const declined = declinedOf(record);
    const owed = filesOwed(changed, files.changes, accepted, declined);
    const shown = unaskedKept(filesUnasked(changed, files.changes, accepted, declined));
    run.steps[step.name] = readRecord(record, { taskId, base: read.base, head: read.tip, owed, ...shown, asked });
    wrote = true;
  }
  return { notes, wrote: outrunDropped(run) || wrote };
});
