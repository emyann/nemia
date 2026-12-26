/**
 * What stops a step of a judged run for itself, as the gate, `nemia decide` and the feed's line of the step all say it: its blocker
 * (`stepBlocker`), with the loop its work can be sent back to read off the one read the run was judged on.
 */
import { mergeReads } from '../merge/merge.verb.ts';
import { sendBackOf } from '../merge/merge.ts';
import { runNamespace } from '../run-list/index.ts';
import { stepBlocker } from '../step-ways/step-ways.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import type { Assessment, AssessRead } from '../tick/assess.ts';
import type { StepSpec } from '../step/step.ts';

/** A run judged, as this reads it: what it was judged on, and each step's word. */
type Judged = { readonly read: AssessRead; readonly assessed: Pick<Assessment, 'stepWords'> };

/**
 * The loop a failed step's work can be sent back to (`sendBackOf`), or null.
 * @param read What the run was judged on.
 * @param step The step.
 */
export function loopSentBack(read: AssessRead, step: StepSpec) {
  const { steps, run, phaseOf, signedOff, asked, spendOf, verdictOf, roundAsks } = read;
  return sendBackOf(steps, run, step, mergeReads(steps, run, phaseOf, signedOff, asked, spendOf, verdictOf), roundAsks);
}

/**
 * What stops the step `name` for itself, with its ways out (`stepBlocker`), or undefined where nothing of its own does.
 * @param judged The run judged.
 * @param name The step's name.
 */
export function stepStop(judged: Judged, name: string) {
  const { read, assessed } = judged;
  const step = read.steps.find((s) => s.name === name);
  const stood = assessed.stepWords.get(name);
  if (step === undefined || stood === undefined) return undefined;
  const loop = stepMeaningOf(stood.own).sessionFailed ? loopSentBack(read, step) : null;
  return stepBlocker(step, stood, read, { namespace: runNamespace(read.run.factory), loop });
}
