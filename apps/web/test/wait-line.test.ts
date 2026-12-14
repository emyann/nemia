/**
 * A wait node's condition line (src/lib/waitLine.ts): what `waitLineOf` hands the head for a condition served with a reason and a message,
 * with none, still pending, or not filed; and `reasonWords`, the readable form of a code, which the verifier cannot read.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { reasonWords, waitLineOf } from '../src/lib/waitLine.ts';

test("a condition with a reason shows the writer's code and whole message beside its word", () => {
  assert.deepEqual(waitLineOf('merged', { status: 'Unknown', reason: 'Queued', message: 'position 3 of 5' }), {
    name: 'merged',
    word: 'unknown',
    reason: 'Queued',
    message: 'position 3 of 5',
  });
});

test('a condition written with no reason and no message shows its word alone', () => {
  assert.deepEqual(waitLineOf('turn', { status: 'True', reason: null, message: null }), {
    name: 'turn',
    word: 'passed',
    reason: null,
    message: null,
  });
});

test('a condition nothing was written for is pending, with no reason and no message', () => {
  assert.deepEqual(waitLineOf('ci', { status: null, reason: null, message: null }), {
    name: 'ci',
    word: 'pending',
    reason: null,
    message: null,
  });
});

test('a step not filed yet has no word, reason or message for any condition', () => {
  assert.deepEqual(waitLineOf('ci', null), { name: 'ci', word: null, reason: null, message: null });
});

test('an empty message is no message', () => {
  assert.equal(waitLineOf('ci', { status: 'False', reason: 'Ejected', message: '' }).message, null);
});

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
