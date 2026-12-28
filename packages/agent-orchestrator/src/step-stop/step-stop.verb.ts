/**
 * What stops a step of a judged run for itself, as the gate, `nemia decide` and the feed's line of the step all say it: its blocker
 * (`stepBlocker`), with the loop its work can be sent back to read off the one read the run was judged on; and what stops a join, a blocker
 * for each stopped part (`partStops`).
 */
import { openJoins, partsJoined } from '../joined/index.ts';
import { mergeReads } from '../merge/merge.verb.ts';
import { sendBackOf } from '../merge/merge.ts';
import { runNamespace } from '../run-list/index.ts';
import { stepBlocker } from '../step-ways/step-ways.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import type { Assessment, AssessRead } from '../tick/assess.ts';
import type { StepSpec } from '../step/step.ts';
import type { JoinPart, Run } from '../record/record.ts';
import { waitOf } from '../wait/wait.ts';
import { waitedBlocker } from '../waited-ways/waited-ways.ts';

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

/** A part's run as a run waited on (`waitOf`), off what its join last read of it. */
const partWaited = (part: JoinPart) => ({ ...waitOf(part.run, { ...part, record: part }), part: part.part });

/**
 * What stops the join `name`: each stopped part (`partsJoined`), its run and its blocker, in the order of the split. None for a join that
 * passed, a run called off and a step that is no join; nor for a part that asks a person on its own account, whose run says it.
 * @param run The run's record.
 * @param name The step's name.
 */
export const partStops = (run: Pick<Run, 'id' | 'factory' | 'steps' | 'cancelledAt'>, name: string) =>
  openJoins(run)
    .filter(({ step }) => step === name)
    .flatMap(({ join }) => {
      const { stopped } = partsJoined(join.parts);
      return join.parts
        .filter((p) => stopped.includes(p.run))
        .flatMap((p) =>
          waitedBlocker(partWaited(p), { id: run.id, factory: run.factory, held: false }).map((blocker) => ({
            part: p.part,
            run: p.run,
            blocker,
          })),
        );
    });
