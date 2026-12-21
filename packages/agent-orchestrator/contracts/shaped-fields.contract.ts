/**
 * Which fields of a step's output hold a shape's schema (agent-orchestrator, src/shape/shaped.ts, `fieldsMatching`): the fields a
 * closeout's questions, budgets, parts and changes are read from (`questionFields`, `budgetFields`, `partFields`, `changeFields`), each a
 * field whose schema is one the shape knows (`sameSchema`), its `description` aside. What it answers depends on the frozen schema alone,
 * so the pass works it out once per schema and remembers it (`fieldsMatchingOnce`), where it wrote every schema out again on every
 * standing of every step.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import { sameSchema, type knownSchemas } from '../src/shape/shape.ts';

/** A field of an output schema, as `Object.entries` of its `properties` gives it: its name and its schema. */
export type OutputField = readonly [name: string, schema: unknown];

/** The schemas a shape knows, each written out once (`knownSchemas`). */
export type KnownSchemas = ReturnType<typeof knownSchemas>;

export const isAKnownSchema = assume(sameSchema, { pure: true });

/** Whether a field of `fields` is named `name` and holds one of `known`. */
const holdsAKnownSchema = (fields: readonly OutputField[], name: string, known: KnownSchemas) =>
  fields.some(([field, schema]) => field === name && sameSchema(schema, known));

/** Where the field `name` stands in `fields`, -1 where it is none of them. */
const placeOf = (fields: readonly OutputField[], name: string) => fields.findIndex(([field]) => field === name);

const fieldsMatchingSpec = spec<(fields: readonly OutputField[], known: KnownSchemas) => readonly string[]>({
  /** What every caller hands it: an output schema's properties, whose names are its keys and so are each said once. */
  requires: ({ input: [fields] }) => fields.every(([name], i) => placeOf(fields, name) === i),
  ensures: {
    eachListedHoldsAKnownSchema: {
      description: 'Each field it names is a field of the output whose schema the shape knows',
      condition: ({ input: [fields, known], output }) => output.every((name) => holdsAKnownSchema(fields, name, known)),
    },
    noneLeftOut: {
      description: 'Every field of the output whose schema the shape knows is named',
      condition: ({ input: [fields, known], output }) =>
        fields.every(([name, schema]) => !sameSchema(schema, known) || output.includes(name)),
    },
    inTheSchemasOrder: {
      description: "The fields are named once each, in the order the output's schema says them",
      condition: ({ input: [fields], output }) =>
        output.every((name, i) => i === 0 || placeOf(fields, output[i - 1] ?? '') < placeOf(fields, name)),
    },
  },
});

/** `fieldsMatching`'s type, which src/shape/shaped.ts takes: the names of the output's fields that hold a schema the shape knows. */
export type FieldsMatching = Implementation<typeof fieldsMatchingSpec>;
