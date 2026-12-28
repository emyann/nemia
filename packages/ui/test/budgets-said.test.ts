/** What a field shaped as budgets says with no gate (`budgetsSaid`): its rows in order, and null for what is not one. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { budgetsSaid } from '../src/facts/budgets.ts';

test('the rows of a budgets field are read in its order, each with its reason or none', () => {
  const rows = [
    { step: 'paint', usd: 4, why: 'two coats' },
    { step: 'hang', usd: 1.5 },
  ];
  assert.deepEqual(budgetsSaid(rows), [
    { step: 'paint', usd: 4, why: 'two coats' },
    { step: 'hang', usd: 1.5, why: null },
  ]);
});

test('REFUSED: a value that is no list, and a list with a row that names no amount', () => {
  for (const value of [undefined, null, 'four dollars', { step: 'paint', usd: 4 }, [{ step: 'paint' }], [{ step: 'paint', usd: '4' }]])
    assert.equal(budgetsSaid(value), null, JSON.stringify(value));
});
