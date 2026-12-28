import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cardsWords, sentCount, sentMade, sentNothing, sentPieces, sentSaid } from '../src/lib/sentWords';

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

test('what a node sent: how many it made, whether it did nothing, its words in a sentence and under its node', () => {
  const at = '2026-12-24T10:00:00.000Z';
  const proposal = { item: 'a', proposal: 'p-1', act: 'approved', message: null } as const;
  const read = (sent: Parameters<typeof sentCount>[0]) => [sentCount(sent), sentNothing(sent), sentSaid(sent), sentMade(sent)];
  assert.deepEqual(read(undefined), [null, false, null, null], 'a step that sent nothing yet');
  assert.deepEqual(read({ cards: [], at }), [0, true, 'no card', 'no card']);
  assert.deepEqual(read({ cards: [], proposals: [proposal], at }), [0, false, null, null], 'definitions and no card: not nothing');
  assert.deepEqual(sentPieces({ cards: [], proposals: [proposal], at }), ['sent 1 definition'], 'a line says how many');
  assert.deepEqual(
    read({
      cards: [
        { card: 'a', act: 'create' },
        { card: 'b', act: 'filed' },
      ],
      at,
    }),
    [2, false, 'filed 2 cards', '2 cards'],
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
    [0, true, 'declined 2 cards', 'declined 2 cards'],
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
    [0, true, 'refused 1 card, left 1', 'refused 1 card, left 1'],
  );
  assert.deepEqual(
    read({ cards: [{ card: 'a', act: 'patched' }], at }),
    [0, false, 'left 1 card', 'left 1 card'],
    'already amended: in place, not nothing',
  );
  assert.deepEqual(
    read({ cards: [{ card: 'a', act: 'patch' }], at }),
    [0, false, 'amended 1 card', 'amended 1 card'],
    'amended: no count, yet not nothing',
  );
  const runs = (n: number) => ({ runs: Array.from({ length: n }, (_, i) => ({ part: `p-${i}`, run: `r-${i}`, at })) });
  assert.deepEqual(read(runs(0)), [0, true, 'no run', 'no run']);
  assert.deepEqual(read(runs(1)), [1, false, 'started 1 run', '1 run']);
  assert.deepEqual(read(runs(5)), [5, false, 'started 5 runs', '5 runs']);
  assert.deepEqual(read({ run: 'r-2', at }), [null, false, null, null], 'a node that starts one run says its state');
});
