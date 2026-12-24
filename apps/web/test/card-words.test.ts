import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cardsWords } from '../src/lib/cardWords';

test('a card node says what it did to its cards, not filed for each', () => {
  assert.equal(
    cardsWords([
      { card: 'a', act: 'delete' },
      { card: 'b', act: 'delete' },
    ]),
    'removed 2 cards',
  );
  assert.equal(cardsWords([{ card: 'a', act: 'patch' }]), 'amended 1 card');
  assert.equal(
    cardsWords([
      { card: 'a', act: 'create' },
      { card: 'b', act: 'create' },
      { card: 'c', act: 'filed' },
    ]),
    'filed 2 cards, left 1',
  );
  assert.equal(
    cardsWords([
      { card: 'a', act: 'create' },
      { card: 'b', act: 'refused', message: 'work=chore: the factory takes work=fix' },
    ]),
    'filed 1 card, refused 1',
  );
  assert.equal(cardsWords([]), 'no card');
});
