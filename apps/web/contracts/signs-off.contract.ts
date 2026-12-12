/**
 * The rows of "Signs off with" (`signsOffRows`, src/lib/signsOff.ts): one row for each field of the output a step signs off with, in the
 * order the api serves who declares each (`owners`: the agent's fields first, then the step's), each with its declarer as served,
 * whether the merged schema requires it, its description, and whether a rule stands above it, which it does where its declarer is not
 * the row's before it. The type word each row shows is `fieldTypeWord`'s, held by its node test.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import type { OutputDeclarer, StepOutputServed } from 'objects';
import { fieldDescription, fieldTypeWord, requiredFields } from '../src/lib/schemaFields.ts';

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

/**
 * What the merged schema says of a field, which the verifier cannot read (a schema is any JSON): declared with what the laws lean on of
 * it, and held on real schemas by `test/workflow-files.test.ts`.
 * @public tsverify reads these declarations through this export.
 */
export const requiredFieldsOf = assume(requiredFields, {
  pure: true,
  ensures: { names: { description: 'It lists names', condition: ({ output }) => output.every((field) => typeof field === 'string') } },
});
export const fieldDescriptionOf = assume(fieldDescription, {
  pure: true,
  ensures: { text: { description: 'It says text or nothing', condition: ({ output }) => output === null || typeof output === 'string' } },
});
export const fieldTypeWordOf = assume(fieldTypeWord, {
  pure: true,
  ensures: { text: { description: 'It says a word', condition: ({ output }) => typeof output === 'string' } },
});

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
        rows.every((row) =>
          Object.entries(output.owners).some(([field, owner]) => field === row.field && same(row.by, owner) && row.by.file === owner.file),
        ),
    },
    requiredAsTheSchema: {
      description: 'A row is required exactly where the merged schema requires its field',
      condition: ({ input: [output], output: rows }) =>
        rows.every((row) => row.required === requiredFields(output.schema).includes(row.field)),
    },
    describedAsTheSchema: {
      description: 'A row says the description the merged schema gives its field, and nothing where it gives none',
      condition: ({ input: [output], output: rows }) => rows.every((row) => row.description === fieldDescription(output.schema, row.field)),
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
