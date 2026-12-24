/** The letter an option is answered by (`optionLetter`, decide.ts), past `z` too. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { optionLetter } from '../src/decide.ts';

test('letters options a to z, then aa, ab', () => {
  assert.deepEqual([0, 1, 25, 26, 27, 51, 52].map(optionLetter), ['a', 'b', 'z', 'aa', 'ab', 'az', 'ba']);
});
