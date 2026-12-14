/**
 * How a cause of a `Status` names a workflow's step (objects, src/step-field.ts): its `field` is the step as Kubernetes' field paths write
 * a key, `steps[<name>]`, followed by `.<key>` where the cause is about one key of the step's file (`steps[review].model`). The
 * orchestrator writes it (`stepField`) where a folder's parse refuses a step, and the board reads the step back (`stepOfField`).
 * That read is held by examples, since the solver leaves a read over `indexOf` undecided. The board marks the step in the builder from it,
 * never from a sentence of the message. A step's name may hold a dot (`review.v2`), which the brackets keep apart from
 * the key; a name holding `]` is the one a field cannot name, and is read as no step.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const stepFieldSpec = spec<(step: string, key: string | undefined) => string>({
  ensures: {
    wholeStepWithoutAKey: {
      description: 'A cause about the step as a whole is the step alone',
      condition: ({ input: [step, key], output }) => key !== undefined || output === 'steps[' + step + ']',
    },
    keyAfterTheStep: {
      description: 'A cause about one key of the step names the key after a dot',
      condition: ({ input: [step, key], output }) => key === undefined || output === 'steps[' + step + '].' + key,
    },
  },
});

/** `stepField`'s type, which `src/step-field.ts` takes: the field of a cause about the step `step`, and its key where one is given. */
export type StepField = Implementation<typeof stepFieldSpec>;
