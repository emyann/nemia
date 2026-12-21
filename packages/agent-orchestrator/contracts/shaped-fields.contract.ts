/**
 * Which fields of a step's output hold a shape's schema (agent-orchestrator, src/shape/shaped.ts, `fieldsMatching`): the fields a
 * closeout's questions, budgets, parts and changes are read from (`questionFields`, `budgetFields`, `partFields`, `changeFields`), each a
 * field whose schema is one the shape knows (`sameSchema`), its `description` aside. What it answers depends on the frozen schema alone,
 * so the pass works it out once per schema and remembers it (`fieldsMatchingOnce`), where it wrote every schema out again on every
 * standing of every step.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A field of an output schema, as `Object.entries` of its `properties` gives it, with whether its schema is one the shape knows
 * (`sameSchema`).
 */
export type OutputField = readonly [name: string, holdsAKnownSchema: boolean];

/** Where the field `name` stands in `fields`, -1 where it is none of them. */
const placeOf = (fields: readonly OutputField[], name: string) => fields.findIndex(([field]) => field === name);

const fieldsMatchingSpec = spec<(fields: readonly OutputField[]) => readonly string[]>({
  /** What every caller hands it: an output schema's properties, whose names are its keys and so are each said once. */
  requires: ({ input: [fields] }) => fields.every(([name], i) => placeOf(fields, name) === i),
  ensures: {
    eachListedHoldsAKnownSchema: {
      description: 'Each field it names is a field of the output whose schema the shape knows',
      condition: ({ input: [fields], output }) => output.every((name) => fields.some(([field, holds]) => field === name && holds)),
    },
    noneLeftOut: {
      description: 'Every field of the output whose schema the shape knows is named',
      condition: ({ input: [fields], output }) => fields.every(([name, holds]) => !holds || output.includes(name)),
    },
    inTheSchemasOrder: {
      description: "The fields are named once each, and in the order the output's schema says them",
      condition: ({ input: [fields], output }) => {
        const held = fields.filter(([, holds]) => holds);
        return output.length === held.length && output.every((name, i) => name === held[i]?.[0]);
      },
    },
  },
});

/** `fieldsMatching`'s type, which src/shape/shaped.ts takes: the names of the output's fields that hold a schema the shape knows. */
export type FieldsMatching = Implementation<typeof fieldsMatchingSpec>;
