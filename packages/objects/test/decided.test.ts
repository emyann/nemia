/**
 * Whose decision an answer was, as its Schema reads it (`Decided`, `src/decided.ts`): each form taken, each shape that says neither
 * refused. When a statement is taken of a caller is the contract's (`contracts/decided.contract.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { Decided } from 'objects';

const taken = Schema.is(Decided);

test("their own decision, and a user's word passed on, are each read", () => {
  for (const said of [{ how: 'own' }, { how: 'relayed', of: 'ann' }])
    assert.deepEqual(Schema.decodeUnknownSync(Decided)(said), said, JSON.stringify(said));
});

test('REFUSED: a word passed on with nobody named, a word of no list, a name no user takes, and both at once', () => {
  for (const said of [
    {},
    { how: 'relayed' },
    { how: 'guessed' },
    { how: 'relayed', of: '' },
    { how: 'relayed', of: 'system:daemon' },
    { how: 'own', of: 'ann' },
  ])
    assert.equal(taken(said), false, JSON.stringify(said));
});
