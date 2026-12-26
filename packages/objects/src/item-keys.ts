/**
 * Which keys of a list's objects name one of them, and which one is its tag (`itemKeysOf`, proved by
 * `contracts/item-keys.contract.ts`), and a list's schema read into the keys that choice is made from (`keysDeclared`), or into every key
 * an author may name one by (`itemKeysSaid`). Each reads the schema alone, never an item, so every surface names an item the same way.
 * Pure.
 */
import { isObject } from 'effect/Predicate';
import type { ItemKey, ItemKeysOf } from '../contracts/item-keys.contract.ts';
import { branchesOf, branchTypesOf, itemBranchesOf, widgetOf } from './field-widget.ts';

/**
 * The keys that name an item, the first text and a number declared right after it, and the key of its tag, the first that lists its words.
 * @param keys The keys the items' schema declares, in its order.
 */
export const itemKeysOf: ItemKeysOf = (keys) => {
  const tag = keys.find((key) => key.widget === 'words')?.name ?? null;
  const at = keys.findIndex((key) => key.widget === 'prose');
  const text = at === -1 ? undefined : keys.at(at);
  if (text === undefined) return { name: [], tag };
  const next = keys.at(at + 1);
  return { name: next?.widget === 'number' ? [text.name, next.name] : [text.name], tag };
};

/** Whether a key's schema lists the words it may take, in every branch that holds something. */
const listsWords = (schema: unknown) => {
  const branches = branchesOf(schema).filter((branch) => !(isObject(branch) && branch.type === 'null'));
  return (
    branches.length > 0 && branches.every((branch) => isObject(branch) && (Array.isArray(branch.enum) || typeof branch.const === 'string'))
  );
};

/** The `properties` of an object's schema; none where it declares none. */
const propertiesOf = (schema: unknown) => (isObject(schema) && isObject(schema.properties) ? { ...schema.properties } : {});

/** The objects an item of the list `schema` may be, each by the keys it declares; an item that may be null aside. */
const objectsIn = (schema: unknown) =>
  itemBranchesOf(schema)
    .filter((branch) => !(isObject(branch) && branch.type === 'null'))
    .map(propertiesOf);

/**
 * The keys a list's schema declares for its items, each with the widget it picks, in the order it declares them; of items that may be one
 * of several objects, the keys every one of them declares, in the first one's order.
 * @param schema The list's JSON Schema; anything that declares no items reads as no keys.
 */
export function keysDeclared(schema: unknown) {
  const [first = {}, ...rest] = objectsIn(schema);
  return Object.keys(first)
    .filter((name) => rest.every((properties) => Object.hasOwn(properties, name)))
    .map((name) => {
      const said = [first, ...rest].map((properties) => (properties as Record<string, unknown>)[name]);
      const read = { shape: null, types: branchTypesOf(said.flatMap(branchesOf)), enumerated: said.every(listsWords), items: [] };
      return { name, widget: widgetOf(read) } satisfies ItemKey;
    });
}

/**
 * Every key a list's schema declares for an item, those of any one of the objects an item may be: what an author may name an item by.
 * @param schema The list's JSON Schema; anything that declares no items reads as no keys.
 */
export const itemKeysSaid = (schema: unknown) => [...new Set(objectsIn(schema).flatMap((properties) => Object.keys(properties)))];
