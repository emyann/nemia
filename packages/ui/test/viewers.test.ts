/**
 * What a step's file and field are drawn by (src/facts/viewers.ts, objects' field-widget.ts), past what their contracts prove: a file's
 * extension read off its name, and a field's schema read into what `widgetOf` decides on.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { extensionOf, viewerOf } from '../src/facts/viewers.ts';
import { fieldReadOf, widgetOf } from 'objects';

test("extensionOf: the last dot of the name's last segment, lower case; none for no dot or a leading one", () => {
  assert.deepEqual(['report.MD', 'out/a.b/data.json', 'shots/x.png', 'Makefile', '.env', 'dir.d/README'].map(extensionOf), [
    'md',
    'json',
    'png',
    '',
    '',
    '',
  ]);
  assert.equal(viewerOf({ kind: 'text', extension: extensionOf('NOTES.Markdown') }), 'markdown');
  assert.equal(viewerOf({ kind: 'text', extension: extensionOf('check.stdout') }), 'log');
});

test("fieldReadOf: a schema's type words, its enum and an array's items, each word once", () => {
  assert.deepEqual(fieldReadOf({ type: ['string', 'null'], enum: ['a', 'b'] }, null), {
    shape: null,
    types: ['string', 'null'],
    enumerated: true,
    items: [],
  });
  assert.deepEqual(fieldReadOf({ type: 'array', items: { type: 'object' } }, null).items, ['object']);
  assert.deepEqual(fieldReadOf({ type: ['string', 'string'] }, null).types, ['string'], 'a word named twice is read once');
  assert.deepEqual(fieldReadOf(null, 'commit'), { shape: 'commit', types: [], enumerated: false, items: [] });
  assert.equal(widgetOf(fieldReadOf({ type: 'array', items: { type: 'object' } }, null)), 'items');
  const either = { anyOf: [{ type: 'object' }, { type: 'object' }, { type: 'null' }] };
  assert.equal(widgetOf(fieldReadOf({ type: 'array', items: either }, null)), 'items', 'a list whose items are one of several objects');
  const beside = { type: 'object', anyOf: [{ required: ['file'] }, { required: ['line'] }] };
  assert.equal(widgetOf(fieldReadOf({ type: 'array', items: beside }, null)), 'items', 'a type said beside the branches');
  const nullable = { anyOf: [{ type: 'array', items: { type: 'object' } }, { type: 'null' }] };
  assert.equal(widgetOf(fieldReadOf(nullable, null)), 'items', 'a list that may be null, by branches');
  assert.equal(widgetOf(fieldReadOf({ anyOf: [{ type: 'string' }] }, null)), 'json');
});
