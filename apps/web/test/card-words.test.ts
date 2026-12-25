import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cardsFiled, cardsSaid, cardsWords, sentNothing } from '../src/lib/cardWords';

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
      { card: 'c', act: 'started' },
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

test('what a node sent: how many cards it filed, whether it did nothing, and its words', () => {
  const at = '2026-12-24T10:00:00.000Z';
  const proposal = { item: 'a', proposal: 'p-1', act: 'approved', message: null } as const;
  const read = (sent: Parameters<typeof cardsFiled>[0]) => [cardsFiled(sent), sentNothing(sent), cardsSaid(sent)];
  assert.deepEqual(read(undefined), [0, false, null], 'a step that sent nothing yet');
  assert.deepEqual(read({ cards: [], at }), [0, true, 'no card']);
  assert.deepEqual(read({ cards: [], proposals: [proposal], at }), [0, false, null], 'definitions and no card: not nothing');
  assert.deepEqual(
    read({
      cards: [
        { card: 'a', act: 'create' },
        { card: 'b', act: 'filed' },
      ],
      at,
    }),
    [2, false, 'filed 2 cards'],
    'a card the node filed on an earlier pass is counted',
  );
  assert.deepEqual(
    read({
      cards: [
        { card: 'a', act: 'declined' },
        { card: 'b', act: 'declined' },
      ],
      at,
    }),
    [0, true, 'declined 2 cards'],
    'every card declined: nothing done, in the words of its row',
  );
  assert.deepEqual(
    read({
      cards: [
        { card: 'a', act: 'refused' },
        { card: 'b', act: 'started' },
      ],
      at,
    }),
    [0, true, 'refused 1 card, left 1'],
  );
  assert.deepEqual(
    read({ cards: [{ card: 'a', act: 'patched' }], at }),
    [0, false, 'left 1 card'],
    'already amended: in place, not nothing',
  );
  assert.deepEqual(read({ cards: [{ card: 'a', act: 'patch' }], at }), [0, false, 'amended 1 card'], 'amended: no count, yet not nothing');
  assert.deepEqual(read({ runs: [], at }), [0, false, null], 'a node that starts runs');
});
