/**
 * What the contract of `firstSegment` and `runOfKey` (`contracts/run-of-key.contract.ts`) leaves to a test, as the solver cannot yet prove
 * it: the id a path or a key gives holds no slash, held on every string of up to six characters of three letters, a slash among them,
 * and refused of a planted implementation that hands the whole path back. Each law returns to the contract when the verifier can prove it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { tableKeyOf } from '../keyspace/index.ts';
import { firstSegment, RUN_FORGETTING_PREFIX, runOfKey, RUNS_PREFIX } from './run-keys.ts';

const PREFIXES = [RUNS_PREFIX, RUN_FORGETTING_PREFIX];

/** Every string of up to `length` characters of `a`, `x` and `/`, the empty one first. */
const strings = (length: number) => {
  const all = [''];
  let layer = [''];
  for (let n = 0; n < length; n++) {
    layer = layer.flatMap((text) => ['a', 'x', '/'].map((c) => `${text}${c}`));
    all.push(...layer);
  }
  return all;
};

const INPUTS = strings(6);

/** The paths whose first segment, as `first` gives it, holds a slash. */
const slashed = (first: (rest: string) => string) => INPUTS.filter((rest) => first(rest).includes('/'));

/** The keys, under each prefix that names a run, whose run, as `named` gives it, holds a slash. */
const slashedIds = (named: (key: string) => string | null) =>
  PREFIXES.flatMap((prefix) => INPUTS.map((rest) => `${prefix}${rest}`)).filter((key) => named(key)?.includes('/'));

test('the first segment of a path holds no slash, and an implementation that hands the whole path back is refused', () => {
  assert.deepEqual(slashed(firstSegment), []);
  assert.ok(slashed((rest) => rest).length > 0);
});

test('a run a key names holds no slash, and an implementation that hands the whole path after the prefix back is refused', () => {
  assert.deepEqual(slashedIds(runOfKey), []);
  const whole = (key: string) => {
    const prefix = PREFIXES.find((p) => key.startsWith(p));
    return prefix === undefined ? null : key.slice(prefix.length);
  };
  assert.ok(slashedIds(whole).length > 0);
});

test("the prefixes a write is announced under are the keys of the run tables' rows", () => {
  assert.equal(RUNS_PREFIX, tableKeyOf('runs', '', ''));
  assert.equal(RUN_FORGETTING_PREFIX, tableKeyOf('run_forgetting', '', ''));
});
