/** The chip of a step's page in its address (`src/lib/chipAddress.ts`): what it reads and keeps, and that no two chips share a word. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { chipSearch, inChip, outChip, ownChip, setChip, thingChip, thingOf } from '../src/lib/chipAddress.ts';

test('a chip is written beside every other key of the address, and taken back alone', () => {
  const kept = { try: 'design:2', bar: 'step:r-1/design', view: 'design/a.png' };
  assert.deepEqual(setChip({ ...kept, chip: 'report' }, 'told'), { ...kept, chip: 'told' });
  assert.deepEqual(setChip({ ...kept, chip: 'report' }, null), kept);
});

test('a chip that is no word is dropped', () => {
  for (const chip of [undefined, null, 3, true, '', ['told'], { a: 1 }]) assert.deepEqual(chipSearch({ chip }), {});
});

test('a chip of a thing with a slash in its name is read back whole', () => {
  const chip = inChip('design', 'spec/part');
  assert.deepEqual(chipSearch(setChip({}, chip)), { chip });
  assert.notEqual(inChip('design', 'spec'), inChip(null, 'spec'));
});

test('a node an author names as one of Nemia’s own chips keeps a chip of its own', () => {
  for (const of of ['route', 'conditions', 'replies', 'files', 'values'] as const) assert.notEqual(outChip(of), ownChip(of));
});

test('a thing is asked for by its name, and no other chip is read as one', () => {
  assert.equal(thingOf(thingChip('spec:part')!), 'spec:part');
  assert.equal(thingChip(null), undefined);
  for (const chip of [inChip(null, 'thing:spec'), outChip('thing:spec'), ownChip('files'), 'report']) assert.equal(thingOf(chip), null);
});
