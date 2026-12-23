/**
 * What each step's session at work holds of the machine (`StepInUse`, `objects`), laid on the runs a request answers. It is read off
 * each session's own cgroup as the request is answered and kept nowhere: a figure that moves every second, written in a run's status,
 * would write its row and wake a pass over it each time. So the run controller's status holds none, and neither does a watch.
 */
import { Effect } from 'effect';
import type { Run as RunObject, RunStepStatus, StepPhase } from 'objects';
import { EngineService } from '../runtime-client.ts';

/** Whether a step in each phase may have a session alive: at work, or held open on a person. */
const MAY_HOLD: Readonly<Record<StepPhase, boolean>> = {
  pending: false,
  running: true,
  waiting: true,
  succeeded: false,
  failed: false,
  stopped: false,
};

/** The step with what its session holds now (`inUse`), or as it is where none is told, a read that failed among them. */
const stepInUse = Effect.fnUntraced(function* (step: RunStepStatus) {
  if (!MAY_HOLD[step.phase] || step.taskId === null) return step;
  const e = yield* EngineService;
  const read = yield* e.inUse(step.taskId).pipe(Effect.catch(() => Effect.succeed(undefined)));
  if (read === undefined) return step;
  return { ...step, inUse: { memoryBytes: read.memoryBytes ?? null, cpuSeconds: read.cpuSeconds ?? null, at: read.at } };
});

/**
 * `run` with what each of its steps' sessions at work holds of the machine now (`RunStepStatus.inUse`): a new object, the one given left
 * as it is, since a kept one is shared; the same one where no step of it may have a session alive.
 * @param run The run's object, as its status was recorded or judged.
 */
export const runInUse = Effect.fn('runInUse')(function* (run: RunObject) {
  if (!run.status.steps.some((step) => MAY_HOLD[step.phase] && step.taskId !== null)) return run;
  return { ...run, status: { ...run.status, steps: yield* Effect.forEach(run.status.steps, stepInUse) } };
});
