/** The line end a part of an output is closed at (`lineEndIn`), found in the bytes that wait; where the part is cut is proved. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { lineEndIn } from './output-part.ts';

describe('the line end that closes a part of ten bytes or more', () => {
  const waiting = new TextEncoder().encode('one\ntwo\nsix\n');
  for (const [name, held, end] of [
    ['the first that brings the part to its least, not the first there is', 0, 12],
    ['one that brings it to exactly its least', 6, 4],
    ['the first there is, where the part holds its least already', 20, 4],
  ] as const)
    test(name, () => assert.equal(lineEndIn(waiting, held, 10), end));

  test('none, where the bytes hold none there', () => {
    assert.equal(lineEndIn(waiting, 0, 13), null);
    assert.equal(lineEndIn(new TextEncoder().encode('one\ntwo'), 6, 11), null);
  });
});
