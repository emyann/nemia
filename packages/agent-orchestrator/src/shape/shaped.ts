/**
 * Which fields of a step's output hold a schema a shape knows, and the memo that works it out once per output schema. The decision of
 * which names to keep is pure and proved by `contracts/shaped-fields.contract.ts`; `sameSchema` is asked outside it, once per field.
 */
import type { FieldsMatching } from '../../contracts/shaped-fields.contract.ts';
import type { StepSpec } from '../step/step.ts';
import { knownSchemas, sameSchema } from './shape.ts';

/**
 * The names of the fields of an output that hold a known schema, in the output's order.
 * @param fields An output schema's properties, each a name and whether its schema is one a shape knows.
 */
export const fieldsMatching: FieldsMatching = (fields) => fields.filter(([, holds]) => holds).map(([name]) => name);

/**
 * A reader of the fields a step's `output:` declares that hold one of `known`, which works each output schema out once: the frozen
 * steps are the same objects from one pass to the next, so the schema object is what the answer is remembered by.
 * @param known The schemas a shape knows, as `knownSchemas` wrote them.
 */
export const fieldsMatchingOnce = (known: ReturnType<typeof knownSchemas>) => {
  const remembered = new WeakMap<object, readonly string[]>();
  return (step: StepSpec | undefined) => {
    const schema = step?.output?.schema;
    if (!schema) return [];
    const found = remembered.get(schema);
    if (found) return found;
    const fresh: readonly string[] = fieldsMatching(
      Object.entries(schema.properties ?? {}).map(([name, one]) => [name, sameSchema(one, known)]),
    );
    remembered.set(schema, fresh);
    return fresh;
  };
};
