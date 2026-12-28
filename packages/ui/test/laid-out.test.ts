/**
 * Where a part is laid out in its box (`laidOutIn`, `src/facts/laidOut.ts`), read while the box is drawn at its own size and while a sheet
 * that grows out of its press draws it small: the same place either way, which what scrolls a body as it opens rests on.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { laidOutIn } from '../src/facts/laidOut.ts';

/** A box laid out 800 by 400, holding one of 100 by 50 at 200, 600, drawn from `left`, `top` at `x` and `y` of their size. */
const drawn = ({ left, top, x, y }: { left: number; top: number; x: number; y: number }) => ({
  box: { getBoundingClientRect: () => ({ left, top, width: 800 * x, height: 400 * y }), offsetWidth: 800, offsetHeight: 400 },
  part: { getBoundingClientRect: () => ({ left: left + 200 * x, top: top + 600 * y, width: 100 * x, height: 50 * y }) },
});

test('a part stands at the same place in its box however small the box is drawn', () => {
  for (const at of [
    { left: 0, top: 0, x: 1, y: 1 },
    { left: 40, top: 180, x: 1, y: 1 },
    { left: 640, top: 320, x: 0.125, y: 0.0625 },
  ]) {
    const { box, part } = drawn(at);
    assert.deepEqual(laidOutIn(box, part), { top: 600, left: 200, width: 100, height: 50 }, JSON.stringify(at));
  }
});

test('a box with no size yet is read as drawn at its own', () => {
  const flat = { getBoundingClientRect: () => ({ left: 10, top: 20, width: 0, height: 0 }), offsetWidth: 0, offsetHeight: 0 };
  const part = { getBoundingClientRect: () => ({ left: 15, top: 30, width: 5, height: 5 }) };
  assert.deepEqual(laidOutIn(flat, part), { top: 10, left: 5, width: 5, height: 5 });
});
