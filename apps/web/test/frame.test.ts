/**
/**
 * The frame's measure (src/lib/frame.ts): what it says of its own size.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { sized, sizeOf } from '../src/lib/frame.ts';

const FRAME = { width: 768, height: 638 };

describe('sized and sizeOf: what the board measures of a frame', () => {
  test('a frame hidden or squeezed flat has no size, and one drawn has', () => {
    assert.equal(sized({ width: 0, height: 0 }), false);
    assert.equal(sized({ width: 768, height: 0 }), false);
    assert.equal(sized({ width: 0, height: 638 }), false);
    assert.equal(sized(FRAME), true);
    assert.deepEqual(sizeOf({ clientWidth: 704, clientHeight: 0 }), { width: 704, height: 0 });
  });
});
