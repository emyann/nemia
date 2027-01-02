/**
 * The output a preview is filled with where its author sent none (`sampleOf`): a value for each field a step's output declares, made from
 * the schema alone, so the same schema always has the same one. A field of a shape takes the shape's fixed sample; any other the author's
 * own example or default, else a listed value, a branch, or a plain value of its type (`sampleSourceOf`, proved by
 * `contracts/sample-source.contract.ts`). A schema may ask more than that gives (a pattern, a length): the sample is checked against it as
 * one sent is, and its refusal says to give an example. Pure.
 */
import { isObject } from 'effect/Predicate';
import { FIELD_SHAPES, fieldWords, type FieldShape } from 'objects';
import type { SampleSourceOf, SampleType } from '../../contracts/sample-source.contract.ts';

/**
 * Where the sample of one schema is taken from: its field's shape, the author's example, their default, a value it lists, one of its
 * branches, or its type.
 * @public tsverify proves it by its name.
 * @param said What the schema says that a sample can be taken from.
 */
export const sampleSourceOf: SampleSourceOf = (said) => {
  if (said.shape !== null) return { from: 'shape' };
  if (said.example) return { from: 'example' };
  if (said.default) return { from: 'default' };
  if (said.listed) return { from: 'listed' };
  if (said.branches) return { from: 'branch' };
  const [first] = said.types.filter((t) => t !== 'null');
  if (first !== undefined) return { from: 'type', type: first };
  return { from: 'type', type: said.types.length === 0 ? 'string' : 'null' };
};

/**
 * The fixed sample of each shape. `nth` is empty for the first field of a shape and `-2`, `-3` for the next ones, since a run refuses two
 * questions of one title, two budgets of one step and two asks of one name across its fields.
 */
const SHAPE_SAMPLES: Readonly<Record<FieldShape, (nth: string) => unknown>> = {
  questions: (nth) => [
    {
      title: `Which option should it take${nth}?`,
      body: 'What you need to know to choose, and what depends on it.',
      options: [
        { label: 'The first', meaning: 'What choosing it does, and what it costs.' },
        { label: 'The second', meaning: 'What choosing this one does instead.' },
      ],
      recommended: 'The first',
      multiple: false,
    },
  ],
  budgets: (nth) => [{ step: `next-step${nth}`, usd: 5, why: 'What like steps cost, and what this work adds.' }],
  parts: () => [
    { name: 'first', title: 'The first part', brief: 'What the first part asks of its run.', after: [] },
    { name: 'second', title: 'The second part', brief: 'What the second part asks of its run.', after: ['first'] },
  ],
  changes: (nth) => [
    {
      kind: 'Card',
      action: 'create',
      name: `sample-card${nth}`,
      resourceVersion: null,
      body: 'A card this step would file\n\nWhat its run is asked to do.',
      labels: [],
      files: [],
      workflow: null,
    },
  ],
  asks: (nth) => [
    { kind: 'do', name: `sample-task${nth}`, what: 'Something only a person can do', why: 'Why the work needs it.' },
    { kind: 'wait', name: `sample-wait${nth}`, on: { kind: 'Run', name: `sample-run${nth}` }, why: 'Why the work waits for it.' },
  ],
  link: () => 'https://example.com/',
  commit: () => '0123456789abcdef0123456789abcdef01234567',
};

/** The words of a JSON Schema's `type`. */
const TYPES: readonly SampleType[] = ['string', 'number', 'integer', 'boolean', 'array', 'object', 'null'];

/** `value` as a list: itself, or none where it is no list. */
const listOf = (value: unknown) => (Array.isArray(value) ? (value as unknown[]) : []);

/** The types `schema` names, in its order. */
const typesOf = (schema: Record<string, unknown>) => [schema.type].flat().flatMap((type) => TYPES.filter((known) => known === type));

/** The branches of `schema`: its `anyOf`, else its `oneOf`. */
const branchesOf = (schema: Record<string, unknown>) => {
  const any = listOf(schema.anyOf);
  return any.length > 0 ? any : listOf(schema.oneOf);
};

/** The values `schema` lists: its `const`, else its `enum`. */
const listedOf = (schema: Record<string, unknown>) => (Object.hasOwn(schema, 'const') ? [schema.const] : listOf(schema.enum));

/** Whether a branch takes null alone. */
const isNull = (branch: unknown) =>
  isObject(branch) && (Object.hasOwn(branch, 'const') ? branch.const === null : typesOf(branch).join() === 'null');

/** The plain number `schema` takes: 1, or the nearest bound it says. */
const numberOf = ({ minimum, maximum }: Record<string, unknown>) =>
  Math.min(Math.max(1, typeof minimum === 'number' ? minimum : 1), typeof maximum === 'number' ? maximum : Infinity);

/** A plain value of each type: a text says the name of what holds it, an object every property it declares, a list one item. */
const TYPED: Readonly<Record<SampleType, (schema: Record<string, unknown>, name: string) => unknown>> = {
  string: (_, name) => `Sample ${fieldWords(name)}`,
  number: numberOf,
  integer: numberOf,
  boolean: () => true,
  null: () => null,
  array: (schema, name) => (schema.maxItems === 0 ? [] : [valueOf(schema.items, name)]),
  object: (schema) =>
    Object.fromEntries(
      Object.entries(isObject(schema.properties) ? schema.properties : {}).map(([key, held]) => [key, valueOf(held, key)]),
    ),
};

/** The sample of `schema`, which the field or the property `name` holds. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
function valueOf(schema: unknown, name: string): unknown {
  const said = isObject(schema) ? schema : {};
  const source = sampleSourceOf({
    shape: null,
    example: listOf(said.examples).length > 0,
    default: Object.hasOwn(said, 'default'),
    listed: listedOf(said).length > 0,
    branches: branchesOf(said).length > 0,
    types: typesOf(said),
  });
  switch (source.from) {
    case 'example':
      return listOf(said.examples)[0];
    case 'default':
      return said.default;
    case 'listed':
      return listedOf(said).find((value) => value !== null) ?? null;
    case 'branch':
      return valueOf(branchesOf(said).find((branch) => !isNull(branch)) ?? branchesOf(said)[0], name);
    case 'type':
      return TYPED[source.type](said, name);
    case 'shape':
      return null;
  }
}

/**
 * A value for each field of an output, by its name.
 * @param properties The schema of each field, its shape expanded.
 * @param shapes The shape of each field that names one.
 */
export function sampleOf(properties: Readonly<Record<string, unknown>>, shapes: Readonly<Record<string, FieldShape>>) {
  const nths = new Map(
    FIELD_SHAPES.flatMap((shape) =>
      Object.keys(shapes)
        .filter((name) => shapes[name] === shape)
        .map((name, i) => [name, i === 0 ? '' : `-${i + 1}`] as const),
    ),
  );
  return Object.fromEntries(
    Object.entries(properties).map(([name, schema]) => {
      const shape = Object.hasOwn(shapes, name) ? shapes[name] : undefined;
      return [name, shape === undefined ? valueOf(schema, name) : SHAPE_SAMPLES[shape](nths.get(name) ?? '')];
    }),
  );
}
