/**
 * Where a gate of files stands as a no to one of its files is judged (`gateStands`), which `gateNo` decides by; and the noes a pass finds
 * too late (`lateNoes`): asked while the run could still take them, and overtaken by the step after the gate before a pass filed them. Each
 * is kept on the gated step as it was given, with why it was refused, so it is never dropped in silence. Pure.
 */
import { approvalOf } from '../wait-point/wait-point.ts';
import { tryOf, type Run, type StepStatus } from '../record/record.ts';
import { ownStatus, type FilesSentBack } from '../status/status.ts';
import { satisfiesAfter } from '../step-meaning/step-meaning.ts';
import type { StepSpec } from '../step/step.ts';
import type { RunRead } from '../tick/told.verb.ts';
import { waitFiled } from '../wait-node/index.ts';
import { filesKept, gateNo, noFileOwed } from './gate-files.ts';

/** The steps that wait on `step` alone or among others. */
const followersOf = (steps: readonly StepSpec[], step: StepSpec) => steps.filter((s) => s.after.includes(step.name));

/**
 * Where a gate stands, as `gateNo` judges a no to one of its files.
 * @param run The run's record, with its approvals.
 * @param steps The run's steps.
 * @param step The gated step.
 * @param ownOf What a step's own work has come to.
 * @param landed Whether the run's work is on its base already (`workLanded`), which may be before the step that lands it is done.
 */
export function gateStands(run: Run, steps: readonly StepSpec[], step: StepSpec, ownOf: (step: StepSpec) => StepStatus, landed: boolean) {
  const followers = followersOf(steps, step);
  const approved = approvalOf(run, step.name) !== undefined;
  return {
    done: satisfiesAfter(ownOf(step)),
    approved,
    holds: !approved && !noFileOwed(step, run),
    handedOn: followers.length === 0 || followers.some((s) => waitFiled(s, run.steps[s.name])),
    nextDone: landed || followers.length === 0 || followers.some((s) => satisfiesAfter(ownOf(s))),
  };
}

/**
 * Why a no comes too late for a gate that opened by itself.
 * @param step The gated step.
 */
export const landedWords = (step: StepSpec) => `${step.name} held nothing, and its files have landed as they are`;

/**
 * The noes of gates of files that wait for a pass and come too late: the gate opened by itself, and its files landed or the step after it
 * is done. Each is kept on its gated step with why it was refused, and its ask is void. Changes `run` in place.
 * @param run The run's record, as the pass holds it.
 * @param read The pass's read of the run: its steps, what their work has come to, and the asks that wait.
 * @param landed Whether the run's work is on its base already (`workLanded`).
 */
export function lateNoes(run: Run, read: RunRead, landed: boolean) {
  const { steps } = read;
  const notes: string[] = [];
  const ownOf = (step: StepSpec) => ownStatus(step, run, read.phaseOf, read.signedOff, read.asked, steps, read.spendOf);
  const isLate = (files: FilesSentBack | undefined) => {
    const step = steps.find((s) => s.name === files?.gate);
    const record = step === undefined ? undefined : run.steps[step.name];
    if (files?.answer === undefined || step === undefined || record === undefined) return false;
    if (files.answer.try !== tryOf(run, step.name) || approvalOf(run, step.name) !== undefined) return false;
    if (gateNo(gateStands(run, steps, step, ownOf, landed)) !== 'gone-on') return false;
    const refused = `${landedWords(step)}: what you declined was not sent back`;
    run.steps[step.name] = filesKept(record, [], { ...files.answer, refused });
    notes.push(`${step.name}: ${refused}.`);
    return true;
  };
  const late = [...read.asks.filter((ask) => isLate(ask.files)), ...read.roundAsks.filter((ask) => isLate(ask.merge?.files))];
  return { notes, late };
}
