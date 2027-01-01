/**
 * The output a preview makes from a schema (sample.ts): its shaped fields are ones a run takes, and a nested schema is filled whole with a
 * value it takes. Where each value is taken from is `contracts/sample-source.contract.ts`'s.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Ajv } from 'ajv';
import { FIELD_SHAPES } from 'objects';
import { SHAPES } from '../question/index.ts';
import { previewAnswered, previewRead } from './preview.ts';
import { sampleOf } from './sample.ts';

const objectOf = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

for (const shape of FIELD_SHAPES)
  test(`two fields of ${shape} are made a sample a run takes, marked or written out as the shape's schema`, () => {
    for (const field of [{ 'x-shape': shape }, SHAPES[shape]]) {
      const read = previewRead({ schema: objectOf({ one: field, two: field }), use: 'gate' });
      assert.ok('given' in read);
      const check = new Ajv({ strict: false }).compile(objectOf({ one: SHAPES[shape], two: SHAPES[shape] }));
      assert.equal(check(read.given), true, JSON.stringify(check.errors));
      assert.deepEqual(previewAnswered(read, []).refusals, []);
    }
  });

test('a nested schema is filled whole with a value it takes, no null where it takes another, and the same each time', () => {
  const schema = objectOf({
    cut: {
      type: 'array',
      items: objectOf({
        word: { enum: [null, 'high', 'low'] },
        said: { anyOf: [{ type: 'null' }, objectOf({ count: { type: 'integer', minimum: 3 } })] },
        maybe: { type: ['null', 'string'] },
      }),
    },
    empty: { type: 'array', items: { type: 'string' }, maxItems: 0 },
    fixed: { const: 'one' },
    shown: { type: 'string', pattern: '^[a-z]+$', examples: ['abc'] },
  });
  const made = sampleOf(schema.properties, {});
  const check = new Ajv({ strict: false }).compile(schema);
  assert.equal(check(made), true, JSON.stringify(check.errors));
  assert.deepEqual(made, sampleOf(schema.properties, {}));
  assert.deepEqual([made.empty, made.fixed, made.shown], [[], 'one', 'abc']);
  assert.ok(!JSON.stringify(made).includes('null'));
});
