/**
 * What the output shapes (`"x-shape"`: questions, budgets) read a value and a schema by: an object's own fields and a list's items as fresh
 * values, and whether a field's schema is one a shape expands to. Pure, and read without a type predicate or a cast, so that what a step's
 * status reads through it (`closeoutRefusals`) is checked pure by the contracts' verifier, which also counts only a spread as an array
 * allocated here: a key list is spread before it is sorted, where the linter would call the spread useless.
 */

/**
 * `value`'s own fields, as a fresh record, where it is an object that is no list; else undefined.
 * @param value Any value, read as JSON is.
 */
export const fieldsOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : undefined;

/**
 * `value`'s items, as a fresh list, where it is a list; else undefined.
 * @param value Any value, read as JSON is.
 */
export const itemsOf = (value: unknown) => (Array.isArray(value) ? Array.from<unknown>(value) : undefined);

/** A value's JSON with every object's keys sorted, so two schemas compare whatever order their keys were written in. */
const canonical = (value: unknown) =>
  JSON.stringify(value, (_key, v: unknown) => {
    const fields = fieldsOf(v);
    if (!fields) return v;
    // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
    const entries = [...Object.entries(fields)];
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(entries);
  });

/**
 * The schemas a field's is compared with (`sameSchema`), each written out once with its keys sorted, with its `type` and its items'
 * property names: a module holds them as a constant, so a pass that reads every step's fields writes out a field's schema only where
 * those two match a known one's.
 * @param known The schemas, as a shape's module declares them.
 */
export const knownSchemas = (known: readonly unknown[]) =>
  known.map((schema) => ({ text: canonical(schema), type: fieldsOf(schema)?.type, items: itemNames(fieldsOf(schema)?.items) }));

/** The sorted property names of a list's `items` schema, joined: a cheap signature two schemas that are the same must share. */
const itemNames = (items: unknown) => {
  const properties = fieldsOf(fieldsOf(items)?.properties);
  if (!properties) return '';
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const names = [...Object.keys(properties)];
  names.sort();
  return names.join(',');
};

/**
 * Whether a field's schema is one of `known`, its `title` and `description` aside.
 * @param schema A field's JSON schema.
 * @param known The schemas it is compared with, as `knownSchemas` wrote them.
 */
export const sameSchema = (schema: unknown, known: ReturnType<typeof knownSchemas>) => {
  const fields = fieldsOf(schema);
  if (!fields) return false;
  const typed = known.filter((one) => one.type === fields.type);
  if (typed.length === 0) return false;
  const items = itemNames(fields.items);
  const near = typed.filter((one) => one.items === items);
  if (near.length === 0) return false;
  const { title: _title, description: _description, ...rest } = fields;
  const text = canonical(rest);
  return near.some((one) => one.text === text);
};
