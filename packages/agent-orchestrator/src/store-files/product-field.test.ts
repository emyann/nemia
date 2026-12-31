/** The field selector of the list of products (`product-field.ts`): the terms it takes, and what it refuses. */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { Invalid } from '../refusal/refusal.ts';
import { productSelected } from './product-field.ts';

describe('productSelected', () => {
  const taken = [
    [undefined, {}],
    ['', {}],
    ['spec.run=r-1', { run: 'r-1' }],
    ['spec.step==implement', { step: 'implement' }],
    ['spec.run=r-1, status.state=lost', { run: 'r-1', state: 'lost' }],
  ] as const;
  for (const [text, selected] of taken) test(`takes ${text}`, () => assert.deepEqual(productSelected(text), selected));

  const refused = [
    'spec.path=a',
    'spec.run!=r-1',
    'spec.run=',
    'spec.run',
    'status.state=gone',
    'spec.run=a,spec.run=b',
    'metadata.namespace=x',
  ];
  for (const text of refused)
    test(`refuses ${text}, on the query's own field`, () => {
      const said = productSelected(text);
      assert.ok(said instanceof Invalid);
      assert.deepEqual(said.details?.causes, [{ reason: 'FieldValueInvalid', field: 'query.fieldSelector' }]);
    });
});
