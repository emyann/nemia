/**
 * The look's motion tokens in Motion's units (`MOTION`, `src/lib/motion.ts`) are a copy of the theme's: the duration to leave, the one
 * to arrive and the standard easing. A copy that drifts from `theme/theme.v4.css` is refused here, on a fixture that differs
 * and on the tree. The theme's duration scale runs from short to long: each step no longer than the next.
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

const STEPS = ['short', 'medium', 'long', 'extra-long'].flatMap((size) => [1, 2, 3, 4].map((n) => `--md3-duration-${size}-${n}`));

/** Each step of `css`'s duration scale that runs longer than the step after it, named `<step> > <next>`. */
const disorder = (css: string) => {
  const steps = STEPS.flatMap((name) => {
    const value = declared(css, name);
    return value === undefined ? [] : [{ name, ms: Number.parseFloat(value) }];
  });
  return steps.slice(1).flatMap((next, i) => (steps[i]!.ms > next.ms ? [`${steps[i]!.name} > ${next.name}`] : []));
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

  test('a step that runs longer than the next is refused', () => {
    const css = ':root { --md3-duration-short-2: 100ms; --md3-duration-short-3: 150ms; --md3-duration-short-4: 110ms; }';
    assert.deepEqual(disorder(css), ['--md3-duration-short-3 > --md3-duration-short-4']);
  });

  test("the theme's durations run from short to long", () => {
    const css = fs.readFileSync(THEME, 'utf8');
    assert.ok(STEPS.filter((name) => declared(css, name) !== undefined).length >= 12, 'the theme declares the scale');
    assert.deepEqual(disorder(css), []);
  });
});
