/**
 * What a Workflow's status serves beside its steps' keys: the settings its page declares (`WorkflowSetting`) and the output a step signs
 * off with (`StepOutputServed`), each field with who declares it (`OutputDeclarer`). Plain Schemas of JSON, as every object of this
 * package is.
 */
import { Schema } from 'effect';
import { FIELD_SHAPES, OUTPUT_DECLARERS, SETTING_TYPES } from './words.ts';

/** One value a setting takes, where it lists them: the value, and what it means, as JSON Schema writes an annotated choice. */
export const SettingChoice = Schema.Struct({
  const: Schema.String.annotate({ description: 'The value.' }),
  description: Schema.String.annotate({ description: 'What the value means, in a sentence a person reads.' }),
});
export type SettingChoice = typeof SettingChoice.Type;

/** One setting a workflow's page declares: its type, what it is for and the value it takes where none is given. */
export const WorkflowSetting = Schema.Struct({
  type: Schema.Literals(SETTING_TYPES).annotate({ description: "The setting's type: string, number or boolean." }),
  description: Schema.String.annotate({ description: 'What the setting is for, as the page says it.' }),
  default: Schema.optionalKey(
    Schema.Union([Schema.String, Schema.Number, Schema.Boolean]).annotate({
      description: 'The value the setting takes where none is given, of its type; absent where the page gives none.',
    }),
  ),
  oneOf: Schema.optionalKey(
    Schema.Array(SettingChoice).annotate({
      description: 'The values the setting takes, each with what it means; absent where it takes any of its type.',
    }),
  ),
  group: Schema.optionalKey(
    Schema.String.annotate({ description: 'The heading the page groups the setting under; absent where the page gives none.' }),
  ),
});
export type WorkflowSetting = typeof WorkflowSetting.Type;

/** Who declares one field of a step's merged output: its agent or the step, by name and the schema file its `output:` line names. */
export const OutputDeclarer = Schema.Struct({
  by: Schema.Literals(OUTPUT_DECLARERS).annotate({ description: "Who declares the field: the step's agent, or the step itself." }),
  name: Schema.String.annotate({ description: "The declarer's name: the agent's, or the step's." }),
  file: Schema.String.annotate({ description: 'The schema file its output: line names, beside the declarer.' }),
});
export type OutputDeclarer = typeof OutputDeclarer.Type;

/**
 * The output a step signs off with, as the loader keeps it: the step's own schema file, the JSON Schema merged from its agent's and its
 * own (the agent's fields first), who declares each field (`owners`, in the schema's order) and the shape each marked field has.
 */
export const StepOutputServed = Schema.Struct({
  file: Schema.String.annotate({ description: "The schema file the step's output: line names, else its agent's." }),
  schema: Schema.Record(Schema.String, Schema.Unknown).annotate({
    description: "The step's output as a JSON Schema: an object whose properties are the fields its closeout declares, each required.",
  }),
  owners: Schema.Record(Schema.String, OutputDeclarer).annotate({
    description: "Who declares each field of the schema, by the field, in the order of its properties: the agent's fields first.",
  }),
  shapes: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Literals(FIELD_SHAPES)).annotate({
      description: 'The shape each marked field has (x-shape), by the field; absent where none is marked.',
    }),
  ),
}).annotate({ description: "The output a step signs off with, merged from its agent's and its own, and who declares each field." });
export type StepOutputServed = typeof StepOutputServed.Type;
