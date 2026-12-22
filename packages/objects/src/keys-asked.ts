/**
 * The keys a read of one object is narrowed to (`?keys=`, of a run's read and a step's): each a dotted path from the answer's root
 * (`status.steps.check`, `tries.checks`), a list on the way read through to each of its items. How a key of the answer stands to those
 * asked (`keyStanding`, proved by its contract), the answer cut to them (`keysPicked`), the names that say which row is which kept
 * beside what was asked (`keysWith`), and whether a key is one the answer may hold, read off its Schema (`keyUnknown`). Pure.
 */
import { Schema } from 'effect';
import type { KeyStandingOf } from '../contracts/key-standing.contract.ts';

/**
 * How the key at `path` stands to the keys asked: `whole` where it or a key above it is asked, `part` where only a key beneath it is,
 * `out` where none of the three is.
 * @param path The key's dotted path from the answer's root.
 * @param asked The keys asked, each a dotted path from the same root.
 */
export const keyStanding: KeyStandingOf = (path, asked) =>
  asked.some((key) => key === path || path.startsWith(key + '.'))
    ? 'whole'
    : asked.some((key) => key.startsWith(path + '.'))
      ? 'part'
      : 'out';

/** Whether `value` is an object of named keys: no list, no null. */
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What is kept of `value`, found at `path`: a list's items each cut at the same path, an object's keys by how each stands. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const pickedAt = (value: unknown, path: string, asked: readonly string[]): unknown => {
  if (Array.isArray(value)) return value.map((item) => pickedAt(item, path, asked));
  return isRecord(value) ? pickedOf(value, path === '' ? '' : `${path}.`, asked) : value;
};

/** The keys of `value` kept, each found under `above`, which is empty at the root and ends with its dot elsewhere. */
const pickedOf = (value: Readonly<Record<string, unknown>>, above: string, asked: readonly string[]) =>
  Object.fromEntries(
    Object.entries(value).flatMap(([key, held]) => {
      const path = above + key;
      const standing = keyStanding(path, asked);
      return standing === 'out' ? [] : [[key, standing === 'whole' ? held : pickedAt(held, path, asked)] as const];
    }),
  );

/**
 * `answer` cut to the keys asked, each with all it holds, in the answer's own shape: a key above one asked holds that one alone, a list on
 * the way holds each of its items cut the same, and a key asked that the answer has not is left out. Pure.
 * @param answer The answer read whole.
 * @param asked The keys to keep, each a dotted path from the answer's root.
 */
export const keysPicked = (answer: object, asked: readonly string[]) => pickedOf({ ...answer }, '', asked);

/** The path of the key above the one at `path`: empty for a key of the root. */
const aboveOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('.')));

/**
 * The keys asked, and those of `beside` that name what they are of: each kept where a key beneath the one that holds it is asked, so a
 * row of a list cut to its check still says which row it is. Pure.
 * @param asked The keys asked, each a dotted path from the answer's root.
 * @param beside The keys that name a row, or say where to read on, each a dotted path from the same root.
 */
export const keysWith = (asked: readonly string[], beside: readonly string[]) => [
  ...asked,
  ...beside.filter((key) => keyStanding(aboveOf(key), asked) === 'part'),
];

/** A JSON Schema, as `Schema.toJsonSchemaDocument` writes it. */
type JsonSchema = Readonly<Record<string, unknown>>;

/** The JSON Schema of an answer: its root, and the definitions its references name. */
type Document = { readonly root: JsonSchema; readonly definitions: Readonly<Record<string, unknown>> };

/** The document of each answer's Schema a key was judged by, written once: a Schema does not change. */
const DOCUMENTS = new WeakMap<Schema.Top, Document>();

/** The JSON Schema of `answer`, kept from the first time it is asked. */
const documentOf = (answer: Schema.Top) => {
  const kept = DOCUMENTS.get(answer);
  if (kept !== undefined) return kept;
  const { schema, definitions } = Schema.toJsonSchemaDocument(answer);
  const made = { root: schema, definitions } satisfies Document;
  DOCUMENTS.set(answer, made);
  return made;
};

/** The schemas a value of `schema` may be, its references, unions and lists read through; a reference already followed adds none. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const formsOf = (schema: unknown, definitions: Document['definitions'], followed: readonly string[] = []): readonly JsonSchema[] => {
  if (!isRecord(schema)) return [];
  const { $ref: ref, items } = schema;
  if (typeof ref === 'string')
    return followed.includes(ref) ? [] : formsOf(definitions[ref.slice('#/$defs/'.length)], definitions, [...followed, ref]);
  const members = schema.anyOf ?? schema.oneOf;
  if (Array.isArray(members)) return members.flatMap((member) => formsOf(member, definitions, followed));
  return schema.type === 'array' ? formsOf(items, definitions, followed) : [schema];
};

/** The keys an object of `form` says it holds, each with its schema: none for a value that is no object, or one of keys of any name. */
const keysOfForm = ({ properties }: JsonSchema) => (isRecord(properties) ? Object.entries(properties) : []);

/** Whether `form` holds keys of any name: a record, or a value of any shape. */
const holdsAnyKey = (form: JsonSchema) =>
  (form.type === 'object' && !isRecord(form.properties)) || form.type === undefined || isRecord(form.additionalProperties);

/** A key asked that an answer has not: the key above the part that is none (empty at the root), and the keys that one takes, if any. */
type KeyUnknown = { readonly above: string; readonly takes: readonly string[] };

/**
 * Why `key` is none an answer of `answer` may hold: where its path leaves the Schema, and the keys there — or undefined where it is one.
 * A key under a record, whose names are its writer's, or under a value of any shape, is one. Pure.
 * @param answer The Schema of the answer read whole.
 * @param key The key asked, a dotted path from the answer's root.
 */
export function keyUnknown(answer: Schema.Top, key: string) {
  const { root, definitions } = documentOf(answer);
  let forms = formsOf(root, definitions);
  let above = '';
  for (const part of key.split('.')) {
    const held = forms.flatMap(keysOfForm);
    const next = held.flatMap(([name, schema]) => (name === part ? [schema] : []));
    if (next.length === 0)
      return forms.some(holdsAnyKey) ? undefined : ({ above, takes: [...new Set(held.map(([name]) => name))].sort() } satisfies KeyUnknown);
    forms = next.flatMap((schema) => formsOf(schema, definitions));
    above = above === '' ? part : `${above}.${part}`;
  }
  return undefined;
}
