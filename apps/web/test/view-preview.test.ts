import assert from 'node:assert/strict';
import { test } from 'vitest';
import { jsonRead, schemaAsked } from '../src/lib/api/viewJson.ts';
import { refusalLinesOf } from '../src/lib/viewPreview.ts';

test('a shaped field of a served schema gets its marker back, its title and description kept, and every other field stays as it is', () => {
  const notes = { type: 'string', description: 'What changed.' };
  const asked = schemaAsked({
    schema: {
      type: 'object',
      properties: { pull: { type: ['string', 'null'], title: 'Pull request', description: 'Where it is judged.', maxLength: 9 }, notes },
      required: ['pull', 'notes'],
      additionalProperties: false,
    },
    shapes: { pull: 'link' },
  });
  assert.deepEqual(asked, {
    type: 'object',
    properties: { pull: { 'x-shape': 'link', title: 'Pull request', description: 'Where it is judged.' }, notes },
    required: ['pull', 'notes'],
    additionalProperties: false,
  });
});

test('a text that holds no JSON object is refused, and broken JSON says the line and the column where it breaks', () => {
  assert.deepEqual(jsonRead('{ "a": [1, "b", { "c": null }] }'), { value: { a: [1, 'b', { c: null }] } });
  for (const other of ['[1]', '3', 'null', '"a"']) assert.ok('trouble' in jsonRead(other), other);
  for (const [text, line, column] of [
    ['', 1, 1],
    ['{ "a": x }', 1, 8],
    ['{\n  "a": 1\n  "b": 2\n}', 3, 3],
    ['{ "a": 1, }', 1, 11],
    ['{ "a": [1, 2 }', 1, 14],
    ['{ "a": 1 } 2', 1, 12],
    ['{ "a": "one\ntwo" }', 1, 8],
    ['{\n  "a": 1', 2, 9],
    ['{ "a": 01 }', 1, 8],
  ] as const) {
    const read = jsonRead(text);
    assert.match('trouble' in read ? read.trouble : 'read', new RegExp(`line ${line}, column ${column}\\b`), text);
  }
});

test('a refusal is led by its place only where its words do not name it', () => {
  const lines = refusalLinesOf([
    { node: '/notes', message: '`/notes` must be string.' },
    { node: 'root', message: 'The children name no element.' },
    { node: null, message: 'It is too large.' },
  ]);
  assert.deepEqual(
    lines.map(({ about }) => about),
    [null, 'root', null],
  );
});
