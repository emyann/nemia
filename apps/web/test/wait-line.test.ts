/**
 * A wait node's condition line (src/lib/waitLine.ts): `reasonWords`, the readable form of a code, which the verifier cannot read.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { reasonWords } from '../src/lib/waitLine.ts';

test('a code is read as lower-case words, split by its letters', () => {
  const rows: ReadonlyArray<[string, string]> = [
    ['Queued', 'queued'],
    ['MergeConflict', 'merge conflict'],
    ['CIFailed', 'ci failed'],
    ['Position3', 'position3'],
    ['HTTP2Error', 'http2 error'],
  ];
  for (const [code, words] of rows) assert.equal(reasonWords(code), words);
});
