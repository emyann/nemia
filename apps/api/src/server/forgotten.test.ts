/**
 * The tokens Forget cleared (`forgottenMarks`): a mark lasts its keeping and no longer, a sign-in takes it off, and a token never
 * forgotten is never read as forgotten. Each read at a time the test gives, never the wall clock.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { forgottenMarks } from './forgotten.ts';

test('a token forgotten stays so for its keeping, and is renewed again once it is past', () => {
  const marks = forgottenMarks(1_000);
  assert.equal(marks.forgotten('a', 0), false, 'nothing forgotten yet');
  marks.forget('a', 0);
  assert.equal(marks.forgotten('a', 999), true);
  assert.equal(marks.forgotten('b', 999), false, 'another token is not forgotten');
  assert.equal(marks.forgotten('a', 1_000), false, 'past its keeping');
});

test('a sign-in takes the mark off a forgotten token', () => {
  const marks = forgottenMarks(1_000);
  marks.forget('a', 0);
  marks.signedIn('a');
  assert.equal(marks.forgotten('a', 1), false);
});
