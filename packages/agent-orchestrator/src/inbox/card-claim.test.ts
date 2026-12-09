/**
 * The card node a run started from no card is refused for (`cardNodeRefusal`): the one that sends the run's own card back
 * (`card: patch` with no `forEach:`) and no other, since a card node that works on the cards of a list has no need of the run's own.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { cardNodeRefusal } from './card-claim.ts';

test('a run with no card is refused its send-back node by name, and a run from a card is not', () => {
  const steps = [{ name: 'plan' }, { name: 'back', card: 'patch' }];
  assert.equal(cardNodeRefusal(steps, null), 'back');
  assert.equal(cardNodeRefusal(steps, 'sort-a1b2'), null);
});

test('a card node that works on other cards is open to a run with no card', () => {
  assert.equal(
    cardNodeRefusal(
      [
        { name: 'file', card: 'create', forEach: 'plan.cards' },
        { name: 'edit', card: 'patch', forEach: 'plan.cards' },
        { name: 'drop', card: 'delete', forEach: 'plan.cards' },
      ],
      null,
    ),
    null,
  );
});
