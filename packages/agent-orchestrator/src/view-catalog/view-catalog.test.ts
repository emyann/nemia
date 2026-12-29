/**
 * The view catalog as it is served (`viewCatalog`): every shape an output schema may name, each with a part the catalog lists and the
 * schema the loader puts in its place (`expandShapes`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FIELD_SHAPES, VIEW_PARTS } from 'objects';
import { expandShapes, SHAPE_KEY } from '../question/index.ts';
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
