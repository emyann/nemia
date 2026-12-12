/**
 * The rows of "Signs off with" (`signsOffRows`, src/lib/signsOff.ts): one row for each field of the output a step signs off with, in the
 * order the api serves who declares each (`owners`: the agent's fields first, then the step's), each with its declarer as served,
 * whether the merged schema requires it, its description, and whether a rule stands above it, which it does where its declarer is not
 * the row's before it. The type word each row shows is `fieldTypeWord`'s, held by its node test.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { OutputDeclarer, StepOutputServed } from 'objects';

/**
 * One row: the field, its type in words, whether it is required, what it says (null where the schema says nothing), who declares it, and
 * whether a rule is drawn above it, between two declarers.
 */
export type SignsOffRow = {
  field: string;
  type: string;
  required: boolean;
  description: string | null;
  by: OutputDeclarer;
  ruled: boolean;
};

/** The fields in the order the api serves who declares each. */
const fieldsOf = (output: StepOutputServed) => Object.keys(output.owners);

/** Whether two declarers are the same one. */
const same = (a: OutputDeclarer, b: OutputDeclarer) => a.by === b.by && a.name === b.name;

/** Whether the merged schema lists `field` among those it requires. */
const requires = (output: StepOutputServed, field: string) => {
  const required = output.schema.required;
  return Array.isArray(required) && required.includes(field);
};

/** The description the merged schema gives `field`, where it gives one as text. */
const describes = (output: StepOutputServed, field: string) => {
  const properties = output.schema.properties;
  if (typeof properties !== 'object' || properties === null) return null;
  const property: unknown = (properties as Record<string, unknown>)[field];
  if (typeof property !== 'object' || property === null) return null;
  const description: unknown = (property as Record<string, unknown>).description;
  return typeof description === 'string' ? description : null;
};

const signsOffRowsSpec = spec<(output: StepOutputServed) => SignsOffRow[]>({
  ensures: {
    aRowAField: {
      description: "One row for each field the api says who declares, in its order: the agent's fields first, then the step's",
      condition: ({ input: [output], output: rows }) =>
        rows.length === fieldsOf(output).length && rows.every((row, i) => row.field === fieldsOf(output).at(i)),
    },
    declaredAsServed: {
      description: 'Each row names the declarer the api serves for its field',
      condition: ({ input: [output], output: rows }) =>
        rows.every((row) => {
          const owner = output.owners[row.field];
          return owner !== undefined && same(row.by, owner) && row.by.file === owner.file;
        }),
    },
    requiredAsTheSchema: {
      description: 'A row is required exactly where the merged schema requires its field',
      condition: ({ input: [output], output: rows }) => rows.every((row) => row.required === requires(output, row.field)),
    },
    describedAsTheSchema: {
      description: 'A row says the description the merged schema gives its field, and nothing where it gives none',
      condition: ({ input: [output], output: rows }) => rows.every((row) => row.description === describes(output, row.field)),
    },
    ruledBetweenDeclarers: {
      description: 'A rule stands above a row exactly where the row before it has another declarer',
      condition: ({ output: rows }) =>
        rows.every((row, i) => {
          const before = rows.at(i - 1);
          return row.ruled === (i > 0 && before !== undefined && !same(before.by, row.by));
        }),
    },
  },
});

/** `signsOffRows`'s type, which src/lib/signsOff.ts takes. */
export type SignsOffRows = Implementation<typeof signsOffRowsSpec>;
