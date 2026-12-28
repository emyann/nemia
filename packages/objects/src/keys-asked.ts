/**
 * The keys a read of one object is narrowed to (`?keys=`, of a run's read and a step's): each a dotted path from the answer's root
 * (`status.steps.check`, `tries.checks`), a list on the way read through to each of its items. How a key of the answer stands to those
 * asked (`keyStanding`, proved by its contract), the answer cut to them (`keysPicked`), the names that say which row is which kept
 * beside what was asked (`keysWith`), whether a key is one the answer may hold, read off its Schema (`keyUnknown`), and whether it is
 * one it does hold, where its names are their writer's (`keyUnheld`). Pure.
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

/** `names`, each once, in order. */
const inOrder = (names: readonly string[]) => [...new Set(names)].sort();

/** The dotted path of `name` under `above`, which is empty at the root. */
const under = (above: string, name: string) => (above === '' ? name : `${above}.${name}`);

/**
 * Where the path `key` leaves the Schema `answer`: the path above, the part of `key` beneath it, the names it says there, and whether a
 * name of any writer's may stand there (`open`); undefined where it says the whole path.
 */
const leftAt = (answer: Schema.Top, key: string) => {
  const { root, definitions } = documentOf(answer);
  let forms = formsOf(root, definitions);
  let above = '';
  const parts = key.split('.');
  for (const [at, part] of parts.entries()) {
    const held = forms.flatMap(keysOfForm);
    const next = held.flatMap(([name, schema]) => (name === part ? [schema] : []));
    if (next.length === 0)
      return { above, rest: parts.slice(at).join('.'), takes: inOrder(held.map(([name]) => name)), open: forms.some(holdsAnyKey) };
    forms = next.flatMap((schema) => formsOf(schema, definitions));
    above = under(above, part);
  }
  return undefined;
};

/**
 * Why `key` is none an answer of `answer` may hold: where its path leaves the Schema, and the keys there — or undefined where it is one.
 * A key under a record, whose names are its writer's, or under a value of any shape, is one. Pure.
 * @param answer The Schema of the answer read whole.
 * @param key The key asked, a dotted path from the answer's root.
 */
export const keyUnknown = (answer: Schema.Top, key: string) => {
  const left = leftAt(answer, key);
  return left === undefined || left.open ? undefined : ({ above: left.above, takes: left.takes } satisfies KeyUnknown);
};

/** The values `value` stands for: a list's items, each read through, none for null or what is not there, else itself. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const valuesOf = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value.flatMap(valuesOf) : value === null || value === undefined ? [] : [value];

/** The values under the Schema's own path `path` in `answer`, each list on the way read through. */
const valuesAt = (answer: object, path: string) =>
  (path === '' ? [] : path.split('.')).reduce<readonly unknown[]>(
    (values, part) => values.flatMap((value) => (isRecord(value) ? valuesOf(value[part]) : [])),
    [answer],
  );

/** Why none of `values`, found at `above`, holds the path `rest`, whose names may have dots; undefined where one does, or there is none. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const unheldIn = (values: readonly unknown[], above: string, rest: string): KeyUnknown | undefined => {
  if (values.length === 0) return undefined;
  const entries = values.flatMap((value) => (isRecord(value) ? Object.entries(value) : []));
  if (entries.some(([name]) => name === rest)) return undefined;
  const beneath = inOrder(entries.flatMap(([name]) => (rest.startsWith(`${name}.`) ? [name] : [])));
  const why = beneath.map((name) =>
    unheldIn(
      entries.flatMap(([one, value]) => (one === name ? valuesOf(value) : [])),
      under(above, name),
      rest.slice(name.length + 1),
    ),
  );
  return why.length === 0 ? { above, takes: inOrder(entries.map(([name]) => name)) } : why.includes(undefined) ? undefined : why[0];
};

/**
 * Why `answer` does not hold `key`, asked under a record whose names are their writer's, where the Schema cannot judge it: the path above
 * what is none, and the names held there. Undefined where the Schema says the whole path (a key left out is then said absent by it), where
 * some row of the answer holds it, and where there is no value above it to judge by. Pure.
 * @param schema The Schema of the answer read whole, whose key it is (`keyUnknown`).
 * @param answer The answer read whole.
 * @param key The key asked, a dotted path from the answer's root.
 */
export const keyUnheld = (schema: Schema.Top, answer: object, key: string) => {
  const left = leftAt(schema, key);
  return left === undefined ? undefined : unheldIn(valuesAt(answer, left.above), left.above, left.rest);
};
