/**
 * The look's motion tokens in Motion's units (`MOTION`, `src/lib/motion.ts`) are a copy of the theme's: the duration to leave, the one
 * to arrive and the standard easing. A copy that drifts from `theme/theme.v4.css` is refused here, on a fixture that differs
 * and on the tree.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOTION } from '../src/lib/motion.ts';

const THEME = path.join(import.meta.dirname, '..', 'theme', 'theme.v4.css');

/** The value a custom property `name` holds in `css`, or undefined where it is not declared. */
const declared = (css: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim();

/** The tokens' differences from `css`, each named; none where `MOTION` is the theme's. */
const drift = (css: string) => {
  const out: string[] = [];
  if (declared(css, '--md3-duration-short-4') !== `${MOTION.short * 1000}ms`) out.push('short');
  if (declared(css, '--md3-duration-medium-2') !== `${MOTION.long * 1000}ms`) out.push('long');
  if (declared(css, '--md-sys-motion-easing-standard') !== `cubic-bezier(${MOTION.ease.join(', ')})`) out.push('ease');
  return out;
};

describe("the look's motion tokens", () => {
  test('a theme with another duration is refused', () => {
    assert.deepEqual(drift(fs.readFileSync(THEME, 'utf8').replace('--md3-duration-short-4: 110ms', '--md3-duration-short-4: 150ms')), [
      'short',
    ]);
  });

  test("MOTION is the theme's", () => {
    assert.deepEqual(drift(fs.readFileSync(THEME, 'utf8')), []);
  });
});
