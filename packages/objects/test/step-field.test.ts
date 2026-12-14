/**
 * `stepField` and `stepOfField`: a cause's field naming a workflow's step. `stepField`'s laws are proved
 * (contracts/step-field.contract.ts); the solver leaves `stepOfField`'s read over `indexOf` undecided, so these examples hold it,
 * writing the fields through `stepField`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { stepField, stepOfField } from '../src/step-field.ts';

test('a step is named in brackets, its key after a dot, and read back whole, a dotted name included', () => {
  for (const [name, key] of [
    ['plan', undefined],
    ['review.v2', 'model'],
    ['a b', 'after'],
  ] as const) {
    assert.equal(stepOfField(stepField(name, key)), name);
  }
});

test('a field of any other form, or a name holding a bracket, names no step', () => {
  for (const field of ['payload.spec.nodes', 'query.limit', 'steps.plan', 'steps[plan', 'steps[plan]x', '']) {
    assert.equal(stepOfField(field), undefined, field);
  }
  assert.equal(stepOfField('steps[a]b].model'), undefined);
});
