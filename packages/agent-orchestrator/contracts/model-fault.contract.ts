/**
 * The code and the key a judged model answers with (agent-orchestrator, src/workflow/models.ts, `modelFault`), of what `modelJudged` says
 * of it: the key is the line of the step a person mends, and no two faults answer the same code on the same key.
 *
 * A word the harness does not list, and an effort the model does not take, are values outside a listed set: `FieldValueNotSupported`. An
 * alias is a model the harness knows, written the wrong way, and a mode the model drops is one the harness takes on another model:
 * `FieldValueInvalid`. A model taken, or judged against no list, has no fault. The words stay `modelWords`'.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ModelJudged } from './model-listed.contract.ts';

/** Why a model named for a step is refused: the cause's code, and the key it is about, `fence` for its harness's own fence key. */
export type ModelFault = {
  readonly reason: 'FieldValueInvalid' | 'FieldValueNotSupported';
  readonly field: 'model' | 'fence' | 'effort';
};

/** Whether `fault` is the code `reason` on the key `field`. */
const says = (fault: ModelFault | undefined, reason: ModelFault['reason'], field: ModelFault['field']) =>
  fault !== undefined && fault.reason === reason && fault.field === field;

const modelFaultSpec = spec<(judged: ModelJudged) => ModelFault | undefined>({
  ensures: {
    takenHasNoFault: {
      description: 'A model that is listed, or judged against no list, has no fault',
      condition: ({ input: [judged], output }) => (judged.kind !== 'listed' && judged.kind !== 'unchecked') || output === undefined,
    },
    unlistedNotSupported: {
      description: 'A word the harness does not list is a model not supported',
      condition: ({ input: [judged], output }) => judged.kind !== 'unlisted' || says(output, 'FieldValueNotSupported', 'model'),
    },
    aliasInvalid: {
      description: 'An alias is an invalid model, since the id it stands for is the one to write',
      condition: ({ input: [judged], output }) => judged.kind !== 'alias' || says(output, 'FieldValueInvalid', 'model'),
    },
    droppedModeOnTheFence: {
      description: 'A mode the model drops is an invalid fence',
      condition: ({ input: [judged], output }) => judged.kind !== 'mode-dropped' || says(output, 'FieldValueInvalid', 'fence'),
    },
    effortNotSupported: {
      description: 'An effort the model does not take is an effort not supported',
      condition: ({ input: [judged], output }) => judged.kind !== 'effort-unlisted' || says(output, 'FieldValueNotSupported', 'effort'),
    },
  },
});

/** `modelFault`'s type, which `src/workflow/models.ts` takes. */
export type ModelFaultOf = Implementation<typeof modelFaultSpec>;
