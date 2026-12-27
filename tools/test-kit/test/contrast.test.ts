/** The contrast arithmetic the board's and the docs' tests share, on colours whose ratios WCAG's own definition gives. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ratio, rgbOf } from 'test-kit/contrast';

const WHITE = [255, 255, 255] as const;

test('the ratio is WCAG’s: black on white is 21, and 4.5 falls between #767676 and #777777 on white', () => {
  assert.equal(ratio([0, 0, 0], WHITE), 21);
  assert.equal(ratio(WHITE, [0, 0, 0]), 21, 'whichever is the lighter');
  assert.equal(ratio(WHITE, WHITE), 1);
  assert.ok(ratio([0x76, 0x76, 0x76], WHITE) > 4.5);
  assert.ok(ratio([0x77, 0x77, 0x77], WHITE) < 4.5);
});

test('an hsl() the theme writes is read in sRGB, and another notation is refused', () => {
  assert.deepEqual(rgbOf('hsl(0 100% 50%)').map(Math.round), [255, 0, 0]);
  assert.deepEqual(rgbOf(' hsl(210 50% 40%) ').map(Math.round), [51, 102, 153]);
  assert.throws(() => rgbOf('#336699'));
});
