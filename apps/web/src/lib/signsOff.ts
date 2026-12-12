/**
 * The rows of "Signs off with": one for each field of the output a step signs off with, its declarer as served, whether the merged
 * schema requires it, what it says and its type in words; proved by `contracts/signs-off.contract.ts`. Pure.
 */
import type { StepOutputServed } from 'objects';
import type { SignsOffRow, SignsOffRows } from '../../contracts/signs-off.contract.ts';
import { fieldDescription, fieldTypeWord, requiredFields } from './schemaFields.ts';

/**
 * The rows of the output a step signs off with, in the order the api serves who declares each field.
 * @param output The step's served output: the merged schema and who declares each field.
 */
export const signsOffRows: SignsOffRows = (output: StepOutputServed) => {
  const entries = Object.entries(output.owners);
  return entries.map(([field, by], at) => {
    const before = entries.at(at - 1)?.[1];
    const row: SignsOffRow = {
      field,
      type: fieldTypeWord(output.schema, field, output.shapes),
      required: requiredFields(output.schema).includes(field),
      description: fieldDescription(output.schema, field),
      by,
      ruled: at > 0 && before !== undefined && (before.by !== by.by || before.name !== by.name),
    };
    return row;
  });
};
