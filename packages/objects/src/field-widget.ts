/**
 * Which widget draws a declared field of a step's output, chosen once per field from its schema and never from its value
 * (`widgetOf`, proved by `contracts/field-widget.contract.ts`), and the field as that choice reads it, from the schema a closeout
 * carries and the shape its `x-shape` named (`fieldReadOf`). Pure.
 */
import type { JsonType, WidgetOf } from '../contracts/field-widget.contract.ts';
import type { FieldShape } from './words.ts';

export type { FieldWidget } from '../contracts/field-widget.contract.ts';

/** The JSON Schema `type` words, in the order a list of them is read. */
const JSON_TYPES: readonly JsonType[] = ['string', 'number', 'integer', 'boolean', 'array', 'object', 'null'];

/**
 * Whether the types but null are exactly the one type `t`: `t` among them, and every other null (a nullable field is drawn by what it is
 * when it is not null). A schema's `type` names each word once, and `fieldReadOf` reads it so.
 */
const only = (types: readonly JsonType[], t: JsonType) => types.some((x) => x === t) && types.every((x) => x === t || x === 'null');

/** Whether the types but null are exactly one scalar. */
const scalar = (types: readonly JsonType[]) =>
  only(types, 'string') || only(types, 'number') || only(types, 'integer') || only(types, 'boolean');

/**
 * The widget of `field`: its shape's where its schema names one; else, by its one type but null, prose for a string (a tag for one that
 * lists its words), a number, a yes or no, a list of scalars or a list of items, one read at a time, for an array of objects, the rows of
 * an object; and its JSON for any other, a schema naming no one type among them.
 * @param field The field as `fieldReadOf` reads it: its shape, its types, whether it lists its words, and an array's items' types.
 */
export const widgetOf: WidgetOf = (field) => {
  const { shape, types, items } = field;
  if (shape !== null) return shape;
  if (only(types, 'string')) return field.enumerated ? 'words' : 'prose';
  if (only(types, 'number') || only(types, 'integer')) return 'number';
  if (only(types, 'boolean')) return 'yesNo';
  if (only(types, 'array') && scalar(items)) return 'list';
  if (only(types, 'array') && only(items, 'object')) return 'items';
  if (only(types, 'object')) return 'record';
  return 'json';
};

/** The `type` words of a schema, as a list: its one word, each word of its list, or none for anything else. */
function typesOf(schema: unknown) {
  if (typeof schema !== 'object' || schema === null) return [];
  const type = (schema as { type?: unknown }).type;
  const words: unknown[] = Array.isArray(type) ? type : [type];
  return JSON_TYPES.filter((t) => words.includes(t));
}

/**
 * The schemas a value of `schema` may be one of: each branch of its `anyOf` or `oneOf`, a branch's own branches among them, or itself.
 * @param schema A JSON Schema.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
export function branchesOf(schema: unknown): unknown[] {
  const { anyOf, oneOf } = typeof schema === 'object' && schema !== null ? (schema as { anyOf?: unknown; oneOf?: unknown }) : {};
  const branches: unknown = anyOf ?? oneOf;
  return Array.isArray(branches) ? branches.flatMap(branchesOf) : [schema];
}

/**
 * The `type` words of a schema, those of each of its branches where it has some; none where a branch names no type, since its values may
 * then be anything.
 * @param schema A JSON Schema.
 */
export function branchTypesOf(schema: unknown) {
  const types = branchesOf(schema).map(typesOf);
  return types.some((words) => words.length === 0) ? [] : JSON_TYPES.filter((t) => types.some((words) => words.includes(t)));
}

/**
 * A field of a step's output as `widgetOf` reads it, from its JSON Schema (`schema`, the closeout's for the field) and the shape its
 * `x-shape` named (null for none): its types, whether it lists its words (`enum`), and an array's items' types,
 * those of each branch where an item may be one of several.
 * @param schema The field's JSON Schema, the closeout's for the field; anything not an object reads as no types.
 * @param shape The shape the field's `x-shape` named, or null for none.
 */
export function fieldReadOf(schema: unknown, shape: FieldShape | null) {
  const object = typeof schema === 'object' && schema !== null ? (schema as { enum?: unknown; items?: unknown }) : {};
  const types = typesOf(schema);
  return {
    shape,
    types,
    enumerated: Array.isArray(object.enum),
    items: types.includes('array') ? branchTypesOf(object.items) : [],
  };
}
