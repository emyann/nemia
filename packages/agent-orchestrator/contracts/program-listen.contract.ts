/**
 * Why an entry of a program's `listens:` is refused (agent-orchestrator, src/template/listens.ts). An entry names one public event,
 * narrowed where wanted by a workflow, a step and a run's labels. Two judgements, each asked where what it reads is known:
 * - `listenRefusal`, where the template or add-on is written and again once its settings are rendered: the event is a lifecycle event, and
 *   one that names a step where the entry narrows by one, or the program would be told nothing and nobody would know why.
 * - `listenUnheld`, where the whole is resolved (a factory made, an add-on attached, an upgrade): the workflow and the step it is narrowed
 *   to are the factory's.
 * What a label may be spelled is `labelRefusal`'s. An entry grants nothing and holds no run: what a program may read is its role binding's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Why an entry could never be heard: its event is no public one, or it narrows by a step an event that names none. */
export type ListenRefusal = 'UnknownEvent' | 'NoStep';

/** What an entry is narrowed to that the factory does not have. */
export type ListenUnheld = 'UnknownWorkflow' | 'UnknownStep';

/** A step a factory's workflow has, by its workflow and its name. */
export type StepHeld = { readonly workflow: string; readonly name: string };

const listenRefusalSpec = spec<
  (event: string, narrowsByStep: boolean, known: readonly string[], namingAStep: readonly string[]) => ListenRefusal | null
>({
  ensures: {
    onlyAPublicEventIsHeard: {
      description: 'An entry is refused for its event exactly when that is none of the lifecycle events',
      condition: ({ input: [event, , known], output }) => (output === 'UnknownEvent') === !known.includes(event),
    },
    aStepNarrowsOnlyWhatNamesOne: {
      description: 'An entry on a public event is refused for its step exactly when it is narrowed by one and the event names none',
      condition: ({ input: [event, narrowsByStep, known, namingAStep], output }) =>
        (output === 'NoStep') === (known.includes(event) && narrowsByStep && !namingAStep.includes(event)),
    },
  },
});

/** `listenRefusal`'s type, which `src/template/listens.ts` takes. */
export type ListenRefusalOf = Implementation<typeof listenRefusalSpec>;

/** Whether the factory offers `workflow`, or the entry names none (null). */
const workflowHeld = (workflow: string | null, workflows: readonly string[]) => workflow === null || workflows.includes(workflow);

/** Whether `steps` holds the step `step` of `workflow`, or of any workflow where the entry names none (null). */
const stepHeld = (workflow: string | null, step: string, steps: readonly StepHeld[]) =>
  steps.some((one) => one.name === step && (workflow === null || one.workflow === workflow));

const listenUnheldSpec = spec<
  (workflow: string | null, step: string | null, workflows: readonly string[], steps: readonly StepHeld[]) => ListenUnheld | null
>({
  ensures: {
    itsWorkflowIsTheFactorys: {
      description: 'An entry is refused for its workflow exactly when it names one the factory does not offer',
      condition: ({ input: [workflow, , workflows], output }) => (output === 'UnknownWorkflow') === !workflowHeld(workflow, workflows),
    },
    itsStepIsThatWorkflows: {
      description:
        'An entry whose workflow stands is refused for its step exactly when that workflow, or every workflow where it names none, lacks the step',
      condition: ({ input: [workflow, step, workflows, steps], output }) =>
        (output === 'UnknownStep') === (workflowHeld(workflow, workflows) && step !== null && !stepHeld(workflow, step, steps)),
    },
  },
});

/** `listenUnheld`'s type, which `src/template/listens.ts` takes. */
export type ListenUnheldOf = Implementation<typeof listenUnheldSpec>;
