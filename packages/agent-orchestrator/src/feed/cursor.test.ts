/** The feed's cursor: the two spellings it tells apart, which the contract's laws hold whatever they answer. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { feedCursorRead, feedCursorText } from './cursor.ts';
import { bytesOfBefore, idSpelled } from './spelling.ts';

test('a cursor handed out reads back as its row, and is no byte offset', () => {
  for (const id of [0, 1, 9, 10, 4096, Number.MAX_SAFE_INTEGER]) {
    const text = feedCursorText(id);
    assert.equal(idSpelled(text), id);
    assert.equal(bytesOfBefore(text), false);
    assert.deepEqual(feedCursorRead(text, { floor: 0, end: Number.MAX_SAFE_INTEGER }), { kind: 'at', id });
  }
});

test('a byte offset of the feed of before is expired with the end, and so is a row past it', () => {
  assert.deepEqual(feedCursorRead('4096', { floor: 0, end: 7 }), { kind: 'expired', end: 7 });
  assert.deepEqual(feedCursorRead('0', { floor: 0, end: 7 }), { kind: 'expired', end: 7 });
  assert.deepEqual(feedCursorRead('f8', { floor: 0, end: 7 }), { kind: 'expired', end: 7 });
  assert.deepEqual(feedCursorRead('f7', { floor: 7, end: 7 }), { kind: 'at', id: 7 });
  assert.deepEqual(feedCursorRead('f6', { floor: 7, end: 9 }), { kind: 'expired', end: 9 }, 'the floor and the end each in its place');
});

test('REFUSED: a word that is no cursor', () => {
  for (const text of ['', 'abc', '-1', 'f', 'f01', 'f-1', 'f1.5', ' f1', 'F1', '1f', 'f9007199254740993', 'page-2']) {
    assert.deepEqual(feedCursorRead(text, { floor: 0, end: 7 }), { kind: 'refused' }, text);
  }
});
