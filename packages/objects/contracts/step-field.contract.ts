/**
 * How a cause of a `Status` names a workflow's step (objects, src/step-field.ts): its `field` is the step as Kubernetes' field paths write
 * a key, `steps[<name>]`, followed by `.<key>` where the cause is about one key of the step's file (`steps[review].model`). The
 * orchestrator writes it (`stepField`) where a folder's parse refuses a step, and the board reads the step back (`stepOfField`) to mark
 * it in the builder, never a sentence of the message. A step's name may hold a dot (`review.v2`), which the brackets keep apart from
 * the key; a name holding `]` is the one a field cannot name, and is read as no step.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The text a step's field opens on. */
const OPEN = 'steps[';

/** Whether `field` is of the grammar: `steps[`, a name with no `]`, `]`, then nothing or `.` and a key. */
const ofTheGrammar = (field: string) => {
  const close = field.indexOf(']', OPEN.length);
  return field.startsWith(OPEN) && close >= OPEN.length && (close === field.length - 1 || field.charAt(close + 1) === '.');
};

const stepOfFieldSpec = spec<(field: string) => string | undefined>({
  ensures: {
    readsItsOwnStep: {
      description: 'A step read from a field is the one it names: the field is that step whole, or that step and one of its keys',
      condition: ({ input: [field], output }) =>
        output === undefined || field === `${OPEN}${output}]` || field.startsWith(`${OPEN}${output}].`),
    },
    noBracketInAName: {
      description: 'A step read from a field holds no `]`, so the bracket that closes it is the first',
      condition: ({ output }) => output === undefined || !output.includes(']'),
    },
    readWhereTheFieldNamesOne: {
      description: 'A field of the grammar names a step, and one of any other form (payload.spec.nodes, query.limit) names none',
      condition: ({ input: [field], output }) => (output !== undefined) === ofTheGrammar(field),
    },
  },
});

/** `stepOfField`'s type, which `src/step-field.ts` takes: the step a cause's field names, undefined where it names none. */
export type StepOfField = Implementation<typeof stepOfFieldSpec>;

const stepFieldSpec = spec<(step: string, key: string | undefined) => string>({
  ensures: {
    opensOnTheStep: {
      description: "A step's field opens on the step in brackets",
      condition: ({ input: [step], output }) => output.startsWith(`${OPEN}${step}]`),
    },
    wholeStepWithoutAKey: {
      description: 'A cause about the step as a whole is the step alone',
      condition: ({ input: [step, key], output }) => key !== undefined || output === `${OPEN}${step}]`,
    },
    keyAfterTheStep: {
      description: 'A cause about one key of the step names the key after a dot',
      condition: ({ input: [step, key], output }) => key === undefined || output === `${OPEN}${step}].${key}`,
    },
    readBack: {
      description: 'The board reads back the step the orchestrator wrote, whatever the key, for every name without a `]`',
      condition: ({ input: [step], output }) => {
        if (step.includes(']')) return true;
        const close = output.indexOf(']', OPEN.length);
        return close === OPEN.length + step.length && output.slice(OPEN.length, close) === step;
      },
    },
  },
});

/** `stepField`'s type, which `src/step-field.ts` takes: the field of a cause about the step `step`, and its key where one is given. */
export type StepField = Implementation<typeof stepFieldSpec>;
