/**
 * Which yes `nemia approve` gives (decision 7): the approval of a step at its gate (`approveRun`), or the end of a loop out of rounds as it
 * stands (`acceptRun`), which `nemia accept` gave. Read off the run as it stands, so the command and admission read it alike.
 */
import { Effect } from 'effect';
import { stepsOf } from '../steps/steps.verb.ts';
import { retryable } from '../retry/index.ts';
import { hasGate } from '../status/status.ts';
import { approveFormOf } from './gate.ts';
import { closeoutAsked, closeoutReader, exitVerdicts, harnessBlocked, spendReader, taskPhasesRead } from '../views/views.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';

/**
 * The yes `nemia approve` gives on `stepName` of the run `id` now (`approveFormOf`); for a run that is not there, as its name alone says,
 * and the verb it goes to refuses it.
 */
export const approveForm = Effect.fnUntraced(function* (id: string, stepName: string | undefined) {
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id)))) return approveFormOf([], {}, stepName, () => true);
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const step = steps.find((s) => s.name === stepName);
  if (step === undefined || !step.loop || !hasGate(step, run)) return approveFormOf(steps, run, stepName, () => true);
  const { views, phaseOf } = yield* taskPhasesRead(run);
  const status = retryable(
    step,
    run,
    phaseOf,
    closeoutReader(views, run, steps),
    closeoutAsked(views),
    steps,
    harnessBlocked(views),
    spendReader(views),
    exitVerdicts(views, run, steps),
  ).status;
  return approveFormOf(steps, run, stepName, () => stepMeaningOf(status).atGate);
});
