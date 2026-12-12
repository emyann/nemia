import assert from 'node:assert/strict';
import { test } from 'vitest';
import { selectorTerms, triggerNameFor } from '../src/lib/automation.ts';

test('a new card trigger is named for its workflow, past every name a trigger of the factory holds', () => {
  assert.equal(triggerNameFor('dev', []), 'dev-cards');
  assert.equal(triggerNameFor('dev', ['dev-cards', 'dev-cards-2']), 'dev-cards-3');
  assert.equal(triggerNameFor('dev', ['dev']), 'dev-cards');
});

test('a selector is split into its terms at the commas outside parentheses', () => {
  assert.deepEqual(selectorTerms('a=1, b=2'), ['a=1', 'b=2']);
  assert.deepEqual(selectorTerms('area in (cli,api),work=fix'), ['area in (cli,api)', 'work=fix']);
  assert.deepEqual(selectorTerms('  '), []);
});
