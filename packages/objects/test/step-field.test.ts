/**
 * `stepField` and `stepOfField`: a cause's field naming a workflow's step. The solver proves neither function's laws yet
 * (contracts/step-field.contract.ts: tsverify reads the contract's own constant as unknown), so these examples hold them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { stepField, stepOfField } from '../src/step-field.ts';

test('a step is named in brackets, its key after a dot, and read back whole, a dotted name included', () => {
  assert.equal(stepField('review', undefined), 'steps[review]');
  assert.equal(stepField('review.v2', 'model'), 'steps[review.v2].model');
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
