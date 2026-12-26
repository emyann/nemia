/** A list's schema read into the keys that name its items (`keysDeclared`, `src/item-keys.ts`), which the contract of `itemKeysOf` starts from. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { itemKeysOf, keysDeclared } from '../src/item-keys.ts';

const TEXT = { type: 'string' };
const COUNT = { type: 'integer' };
const listOf = (items: unknown) => ({ type: 'array', items });
const objectOf = (properties: Record<string, unknown>) => ({ type: 'object', properties });

const ROWS: Record<string, { schema: unknown; name: string[]; tag: string | null }> = {
  "the schema's own order, a number right after the text and a word among them": {
    schema: listOf(
      objectOf({ zone: { type: 'boolean' }, place: TEXT, line: COUNT, kind: { type: 'string', enum: ['a', 'b'] }, also: TEXT }),
    ),
    name: ['place', 'line'],
    tag: 'kind',
  },
  'keys that may be null, by a list of types or by branches': {
    schema: listOf(
      objectOf({
        place: { anyOf: [TEXT, { type: 'null' }] },
        line: { type: ['integer', 'null'] },
        kind: { anyOf: [{ type: 'string', enum: ['a'] }, { type: 'null' }] },
      }),
    ),
    name: ['place', 'line'],
    tag: 'kind',
  },
  'items of several objects, by the keys each of them declares': {
    schema: listOf({
      anyOf: [
        objectOf({ kind: { type: 'string', const: 'card' }, card: TEXT, title: TEXT, size: COUNT }),
        objectOf({ size: COUNT, title: TEXT, kind: { type: 'string', const: 'run' } }),
      ],
    }),
    name: ['title', 'size'],
    tag: 'kind',
  },
  'a key that is a text in one object and a number in another names nothing': {
    schema: listOf({ oneOf: [objectOf({ at: TEXT, said: TEXT }), objectOf({ at: COUNT, said: TEXT })] }),
    name: ['said'],
    tag: null,
  },
  'objects that declare no keys': { schema: listOf({ type: 'object' }), name: [], tag: null },
  'no schema at all': { schema: null, name: [], tag: null },
};

for (const [row, { schema, name, tag }] of Object.entries(ROWS))
  test(row, () => assert.deepEqual(itemKeysOf(keysDeclared(schema)), { name, tag }));
