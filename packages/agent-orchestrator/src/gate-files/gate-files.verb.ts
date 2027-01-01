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
import { isRepositoryRun, tryOf, type Run, type StepRecord, type StepStatus } from '../record/record.ts';
import { ownStatus, type FilesSentBack } from '../status/status.ts';
import { satisfiesAfter } from '../step-meaning/step-meaning.ts';
import type { StepSpec } from '../step/step.ts';
import type { RunRead } from '../tick/told.verb.ts';
import { waitFiled } from '../wait-node/index.ts';
import { approvalOf, approvalsOf, dropApprovals } from '../wait-point/wait-point.ts';
import {
  approvalOutrun,
  approvalsKept,
  declinedOf,
  filesKept,
  filesOwed,
  filesReadOf,
  filesUnasked,
  gateAsked,
  gateBranchOf,
  gateNo,
  noFileOwed,
  unaskedKept,
} from './gate-files.ts';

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
    const asked = gateAsked(step);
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

/** The steps that wait on `step` alone or among others. */
const followersOf = (steps: readonly StepSpec[], step: StepSpec) => steps.filter((s) => s.after.includes(step.name));

/**
 * Where a gate stands, as `gateNo` judges a no to one of its files.
 * @param run The run's record, with its approvals.
 * @param steps The run's steps.
 * @param step The gated step.
 * @param ownOf What a step's own work has come to.
 * @param merged Whether the files of this gate are on the run's base already (`workMerged`), which may be before the step that lands them
 *   is done.
 */
export function gateStands(run: Run, steps: readonly StepSpec[], step: StepSpec, ownOf: (step: StepSpec) => StepStatus, merged: boolean) {
  const followers = followersOf(steps, step);
  const approved = approvalOf(run, step.name) !== undefined;
  return {
    done: satisfiesAfter(ownOf(step)),
    approved,
    holds: !approved && !noFileOwed(step, run),
    handedOn: followers.length === 0 || followers.some((s) => waitFiled(s, run.steps[s.name])),
    nextDone: merged || followers.length === 0 || followers.some((s) => satisfiesAfter(ownOf(s))),
  };
}

/**
 * Why a no comes too late for a gate that opened by itself: its files are merged, or the run went on past it with them not merged yet.
 * @param step The gated step.
 * @param merged Whether its files are on the run's base (`workMerged`).
 */
export const lateWords = (step: StepSpec, merged: boolean) =>
  `${step.name} held nothing, and ${merged ? 'its files are merged as they are' : 'the run went on past it'}`;

/**
 * The noes of gates of files that wait for a pass and come too late: the gate opened by itself, and its files are merged or the step
 * after it is done. Each is kept on its gated step with why it was refused, and its ask is void. Changes `run` in place.
 * @param run The run's record, as the pass holds it.
 * @param read The pass's read of the run: its steps, what their work has come to, and the asks that wait.
 * @param mergedOf Whether the files of a gate are on the run's base already (`workMerged`).
 */
export function lateNoes(run: Run, read: RunRead, mergedOf: (step: StepSpec) => boolean) {
  const { steps } = read;
  const notes: string[] = [];
  const ownOf = (step: StepSpec) => ownStatus(step, run, read.phaseOf, read.signedOff, read.asked, steps, read.spendOf);
  const isLate = (files: FilesSentBack | undefined) => {
    const step = steps.find((s) => s.name === files?.gate);
    const record = step === undefined ? undefined : run.steps[step.name];
    if (files?.answer === undefined || step === undefined || record === undefined) return false;
    if (files.answer.try !== tryOf(run, step.name) || approvalOf(run, step.name) !== undefined) return false;
    const merged = mergedOf(step);
    if (gateNo(gateStands(run, steps, step, ownOf, merged)) !== 'gone-on') return false;
    const refused = `${lateWords(step, merged)}: what you declined was not sent back`;
    run.steps[step.name] = filesKept(record, [], { ...files.answer, refused });
    notes.push(`${step.name}: ${refused}.`);
    return true;
  };
  const late = [...read.asks.filter((ask) => isLate(ask.files)), ...read.roundAsks.filter((ask) => isLate(ask.merge?.files))];
  return { notes, late };
}
