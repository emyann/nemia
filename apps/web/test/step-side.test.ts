/**
 * What the contract does not prove of `unmade` (`contracts/step-side.contract.ts`): that what it keeps comes in the order the step
 * consumes it, which the solver runs out of work on.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { unmade } from '../src/lib/stepSide.ts';

test('unmade keeps what the step consumes in the order it consumes it', () => {
  assert.deepEqual(unmade(['plan', 'spec', 'notes', 'brief'], ['spec']), ['plan', 'notes', 'brief']);
  assert.deepEqual(unmade(['b', 'a'], []), ['b', 'a']);
});
