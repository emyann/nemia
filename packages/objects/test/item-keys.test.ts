/** A list's schema read into the keys that name its items (`keysDeclared`, `src/item-keys.ts`), what `itemKeysOf` chooses from. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { itemKeysOf, itemKeysSaid, keysDeclared } from '../src/item-keys.ts';
import { fieldReadOf, widgetOf } from '../src/field-widget.ts';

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
  'what a schema says beside its branches is said of each of them, a key both declare among it': {
    schema: listOf({
      ...objectOf({ file: { ...TEXT, anyOf: [{ minLength: 1 }, { pattern: 'x' }] }, line: COUNT, kind: TEXT }),
      anyOf: [
        { required: ['file'], properties: { kind: { const: 'a' } } },
        { required: ['line'], properties: { kind: { const: 'b' } } },
      ],
    }),
    name: ['file', 'line'],
    tag: 'kind',
  },
  'a list that may be null, by branches': {
    schema: { anyOf: [listOf(objectOf({ file: TEXT, line: COUNT })), { type: 'null' }] },
    name: ['file', 'line'],
    tag: null,
  },
  'objects that declare no keys': { schema: listOf({ type: 'object' }), name: [], tag: null },
  'no schema at all': { schema: null, name: [], tag: null },
};

for (const [row, { schema, name, tag }] of Object.entries(ROWS))
  test(row, () => {
    assert.deepEqual(itemKeysOf(keysDeclared(schema)), { name, tag });
    if (schema !== null) assert.equal(widgetOf(fieldReadOf(schema, null)), 'items');
  });

test('itemKeysSaid: the keys any one of the objects an item may be declares, however deep its branch, and those said beside them', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((key) => objectOf({ [key]: TEXT }));
  assert.deepEqual(itemKeysSaid(listOf({ ...objectOf({ all: TEXT }), anyOf: [{ oneOf: [a, b] }, c] })), ['all', 'a', 'b', 'c']);
  assert.deepEqual(itemKeysSaid(listOf({ type: 'object' })), []);
});
