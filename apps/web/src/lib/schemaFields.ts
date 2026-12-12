/**
 * What a JSON Schema says of one field of an object: whether it is required, what it describes and its type in words. The reading
 * the verifier cannot do (a schema is any JSON), so `contracts/signs-off.contract.ts` declares each `assume`d and
 * `test/workflow-files.test.ts` holds them on real schemas.
 */

/** What an object holds under `key`; nothing for a value that is no object. */
const entryOf = (value: unknown, key: string) => {
  if (typeof value !== 'object' || value === null) return undefined;
  const found: unknown = Object.entries(value).find(([name]) => name === key)?.[1];
  return found;
};

/**
 * The fields the schema lists as required.
 * @param schema The object schema.
 */
export const requiredFields = (schema: Readonly<Record<string, unknown>>) => {
  const required = schema.required;
  return Array.isArray(required) ? required.filter((field): field is string => typeof field === 'string') : [];
};

/**
 * The description the schema gives `field`, where it gives one as text.
 * @param schema The object schema.
 * @param field The field's name.
 */
export const fieldDescription = (schema: Readonly<Record<string, unknown>>, field: string) => {
  const description = entryOf(entryOf(entryOf(schema, 'properties'), field), 'description');
  return typeof description === 'string' ? description : null;
};

/**
 * A field's type in words: the shape it is marked with (`cards`, `questions`), the values of an enum joined by commas, a list as
 * `list of` what it holds (its type, or its properties joined by commas), else its JSON type.
 * @param schema The object schema.
 * @param field The field's name.
 * @param shapes The shape each marked field has (x-shape), by the field.
 */
export const fieldTypeWord = (
  schema: Readonly<Record<string, unknown>>,
  field: string,
  shapes: Readonly<Record<string, string>> | undefined,
) => {
  const shape = Object.entries(shapes ?? {}).find(([name]) => name === field)?.[1];
  if (shape !== undefined) return shape;
  const property = entryOf(entryOf(schema, 'properties'), field);
  if (typeof property !== 'object' || property === null) return 'any';
  const values = entryOf(property, 'enum');
  if (Array.isArray(values)) return values.map((value) => String(value)).join(', ');
  const type = entryOf(property, 'type');
  if (type === 'array') {
    const items = entryOf(property, 'items');
    const properties = entryOf(items, 'properties');
    if (typeof properties === 'object' && properties !== null) return `list of ${Object.keys(properties).join(', ')}`;
    const itemType = entryOf(items, 'type');
    return `list of ${typeof itemType === 'string' ? itemType : 'any'}`;
  }
  return typeof type === 'string' ? type : 'any';
};
