/** A field's name as the title over what it holds (`partTitle`, src/facts/fieldTitle.ts). */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { partTitle } from '../src/facts/fieldTitle.ts';

test('a field name is a part title in sentence case', () => {
  assert.equal(partTitle('workedOut'), 'Worked out');
  assert.equal(partTitle('goal'), 'Goal');
});
