/**
 * The count of the oldest entries a bounded memo lets go of: the oldest first, never the one just added, and no more than the cap asks.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { evictedOf } from './bounded.ts';

test('what is left fits the cap, and no entry goes that the cap did not ask for', () => {
  const rows: [number[], number, number][] = [
    [[], 10, 0],
    [[5], 10, 0],
    [[5, 5], 10, 0],
    [[5, 5, 5], 10, 1],
    [[9, 1, 1], 10, 1],
    [[1, 1, 9], 10, 1],
    [[1, 1, 11], 10, 2],
    [[4, 4, 4, 4], 8, 2],
  ];
  for (const [weights, cap, expected] of rows) assert.equal(evictedOf(weights, cap), expected);
});
