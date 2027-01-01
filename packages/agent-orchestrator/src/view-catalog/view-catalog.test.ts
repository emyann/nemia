/**
 * The view catalog as it is served (`viewCatalog`): every shape an output schema may name, each with a part the catalog lists and the
 * schema the loader puts in its place (`expandShapes`), and every part said to be written or not as a view's check has it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FIELD_SHAPES, VIEW_PARTS } from 'objects';
import { expandShapes, SHAPE_KEY } from '../question/index.ts';
import { nodeRefusals } from '../view/refusals.ts';
import { viewCatalog } from './view-catalog.ts';

test('it lists every part and every shape, each shape with a part it lists and the schema the loader gives a field so marked', () => {
  const { parts, shapes } = viewCatalog();
  assert.deepEqual(parts.map(({ part }) => part).sort(), [...VIEW_PARTS].sort());
  assert.deepEqual(
    shapes.map(({ shape }) => shape),
    [...FIELD_SHAPES],
  );
  for (const { shape, part, schema } of shapes) {
    assert.ok(
      parts.some((one) => one.part === part),
      shape,
    );
    assert.deepEqual(expandShapes({ f: { [SHAPE_KEY]: shape } }).properties, { f: schema }, shape);
  }
});

test('a part is said to be one a view may write exactly where a view that writes it is not refused for it', () => {
  for (const { part, written } of viewCatalog().parts) {
    const node = { key: 'own', type: part, children: [], acts: false, bound: [], listed: [] };
    const refused = nodeRefusals('gate', { nodes: new Set(['own']), fields: new Map() }, node).some(
      ({ reason }) => reason === 'PartShaped',
    );
    assert.equal(written, !refused, part);
  }
});
