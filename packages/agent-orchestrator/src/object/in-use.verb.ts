/**
 * What each step's session at work and its checks' running commands hold of the machine (`StepInUse`, `objects`), laid on the runs a
 * request answers. It is read off each task's own cgroup as the request is answered and kept nowhere: a figure that moves every second,
 * written in a run's status, would write its row and wake a pass over it each time. So the run controller's status holds none, and neither
 * does a watch.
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

/** The tasks of the step's checks whose command runs now; the task that only prints a condition's verdict is none. */
const runningChecks = (step: RunStepStatus) =>
  step.checking === 'command'
    ? (step.checks ?? (step.check ? [step.check] : [])).flatMap((c) =>
        c.condition === undefined && c.started !== null && c.ended === null && c.taskId !== null ? [c.taskId] : [],
      )
    : [];

/** The tasks of the step that may hold something of the machine now: its session, then each running command of its checks. */
const holders = (step: RunStepStatus) =>
  MAY_HOLD[step.phase] ? [...(step.taskId === null ? [] : [step.taskId]), ...runningChecks(step)] : [];

/** The sum of the figures told; null where none was. */
const summed = (figures: readonly (number | undefined)[]) => {
  const told = figures.filter((n) => n !== undefined);
  return told.length === 0 ? null : told.reduce((sum, n) => sum + n, 0);
};

/** The step with what its tasks hold now (`inUse`), or as it is where none is told, a read that failed among them. */
const stepInUse = Effect.fnUntraced(function* (step: RunStepStatus) {
  const e = yield* EngineService;
  const reads = yield* Effect.forEach(holders(step), (task) =>
    e.inUse(task).pipe(
      Effect.catch(() => Effect.succeed(undefined)),
      Effect.map((read) => (read === undefined ? [] : [{ task, ...read }])),
    ),
  );
  const told = reads.flat();
  const last = told.at(-1);
  if (last === undefined) return step;
  const inUse: NonNullable<RunStepStatus['inUse']> = {
    memoryBytes: summed(told.map((read) => read.memoryBytes)),
    cpuSeconds: summed(told.map((read) => read.cpuSeconds)),
    at: last.at,
    tasks: told.map((read) => read.task),
  };
  return { ...step, inUse };
});

/**
 * `run` with what each of its steps' work holds of the machine now (`RunStepStatus.inUse`): a new object, the one given left
 * as it is, since a kept one is shared; the same one where no step of it may have a task alive.
 * @param run The run's object, as its status was recorded or judged.
 */
export const runInUse = Effect.fn('runInUse')(function* (run: RunObject) {
  if (!run.status.steps.some((step) => holders(step).length > 0)) return run;
  return { ...run, status: { ...run.status, steps: yield* Effect.forEach(run.status.steps, stepInUse) } };
});
