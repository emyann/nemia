/** The title over what a field holds: its name (`partTitle`), or the one its schema gives it (`titlesGiven`), src/facts/fieldTitle.ts. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { partTitle, titlesGiven } from '../src/facts/fieldTitle.ts';

test('a field name is a part title in sentence case', () => {
  assert.equal(partTitle('workedOut'), 'Worked out');
  assert.equal(partTitle('goal'), 'Goal');
});

test('a title is the one the schema of a field asked about gives it: none for a blank one, no title, no schema, or a field not asked about', () => {
  const schema = {
    when: { type: 'array', title: 'When it runs' },
    open: { type: 'array' },
    scope: { title: ' ' },
    goal: { title: 'Goal' },
  };
  assert.deepEqual(titlesGiven(['when', 'open', 'scope', 'gone'], schema), { when: 'When it runs' });
});
