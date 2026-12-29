/**
 * What the proof of `nearestWords` leaves to a test: the measure of two words, and that a word is answered wherever one is near, on the
 * words people mistype in a step's file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { NODE_KEYS } from '../step/step.ts';
import { nearTo } from './near.ts';

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

const ROWS: readonly (readonly [word: string, words: readonly string[], near: readonly string[]])[] = [
  ['retry', NODE_KEYS, ['retries']],
  ['cheks', NODE_KEYS, ['checks']],
  ['modle', NODE_KEYS, ['model']],
  ['Harness', NODE_KEYS, ['harness']],
  ['dead-line-seconds', NODE_KEYS, ['deadlineSeconds']],
  ['medum', EFFORTS, ['medium']],
  ['specs', ['plan', 'spec'], ['spec']],
  ['gti', ['git', 'folder'], ['git']],
  ['flavour', NODE_KEYS, []],
  ['timeout', NODE_KEYS, []],
  ['role', NODE_KEYS, []],
  ['ab', ['ac'], []],
  ['', ['a'], []],
  ['plam', ['plan', 'play', 'spec'], ['plan', 'play']],
  ['plam', ['plan', 'plan'], ['plan']],
];

for (const [word, words, near] of ROWS)
  test(`${word || 'no word'} is near ${near.join(' and ') || 'none'}`, () => {
    assert.deepEqual(nearTo(word, words), near);
  });
