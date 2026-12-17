/**
 * What src/lib/closeoutDigest.ts does that apps/web/contracts/closeout-digest.contract.ts does not prove: `digestFieldOf`, which reads a
 * value (the verifier does not read `trim` or an object's keys), `partTitle`, and the two laws of `outlineOf` the verifier leaves
 * bounded (onePartPerFieldThatHolds, eachPartIsItsField), each held by a row.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { digestFieldOf, outlineOf, partTitle } from '../src/lib/closeoutDigest.ts';

const read = (value: unknown, given = true) => digestFieldOf({ name: 'f', widget: 'json', given, value });

test('a null, a blank string, an empty list and an object with no keys hold nothing', () => {
  for (const value of [null, '', '  \n', [], {}]) assert.equal(read(value).empty, true, JSON.stringify(value));
});

test('zero, false, a word, a list of one and an object with a key hold something', () => {
  for (const value of [0, false, 'x', [null], { a: 1 }]) assert.equal(read(value).empty, false, JSON.stringify(value));
});

test('a string is read as its text and a list as its length, and nothing else as either', () => {
  assert.deepEqual([read('why').text, read('why').count], ['why', null]);
  assert.deepEqual([read([1, 2, 3]).text, read([1, 2, 3]).count], [null, 3]);
  assert.deepEqual([read({ a: 1 }).text, read({ a: 1 }).count], [null, null]);
});

test('a field not given is read as not given, whatever its value', () => {
  assert.equal(read(null, false).given, false);
});

test('a field name is a part title in sentence case', () => {
  assert.equal(partTitle('workedOut'), 'Worked out');
  assert.equal(partTitle('goal'), 'Goal');
});

test('the outline has a part for each field that holds something and none for another, each by its name and length', () => {
  const fields = [
    { name: 'goal', value: 'why' },
    { name: 'changes', value: [1, 2] },
    { name: 'risks', value: [] },
    { name: 'open', value: null },
  ].map((f, i) => digestFieldOf({ ...f, widget: 'json', given: i < 3 }));
  assert.deepEqual(outlineOf(fields, 0, 0).parts, [
    { kind: 'field', field: 'goal', count: null },
    { kind: 'field', field: 'changes', count: 2 },
  ]);
});
