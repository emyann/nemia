/**
 * The Checks tab's table (src/lib/statsChecks.ts): the order of its rows, and the checks that leave it for the strip under it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { alwaysQuick, checksTableOf, type CheckRow } from '../src/lib/statsChecks.ts';

/** A row of the `checks` view: ran 10 times, never refused, its slowest tenth at a minute, unless `over` says otherwise. */
const row = (
  workflow: string,
  step: string,
  check: string | null,
  over: { count?: number; refused?: number; p90Ms?: number | null } = {},
) => ({
  workflow,
  step,
  check,
  count: over.count ?? 10,
  medianMs: 30_000,
  p90Ms: over.p90Ms === undefined ? 60_000 : over.p90Ms,
  refused: over.refused ?? 0,
  before: null,
});

const keysOf = (rows: readonly CheckRow[]) => rows.map((one) => `${one.workflow}/${one.step}/${one.check ?? ''}`);

test("checksTableOf: steps in the order first met, each step's named checks, then its all-checks row", () => {
  const { rows } = checksTableOf([
    row('build', 'implement', 'ci'),
    row('build', 'implement', 'local'),
    row('quick', 'implement', 'ci'),
    row('build', 'implement', null),
    row('quick', 'implement', null),
  ]);
  assert.deepEqual(keysOf(rows), [
    'build/implement/ci',
    'build/implement/local',
    'build/implement/',
    'quick/implement/ci',
    'quick/implement/',
  ]);
});

test('checksTableOf: a quick named check that never refused moves to the strip', () => {
  const { rows, quick } = checksTableOf([row('build', 'land', 'merged', { p90Ms: 2_000 }), row('build', 'land', null)]);
  assert.deepEqual(keysOf(rows), ['build/land/']);
  assert.deepEqual(quick, { names: ['merged'], runs: 10 });
});

test('checksTableOf: a quick all-checks row stays in the table', () => {
  const { rows, quick } = checksTableOf([row('build', 'land', null, { p90Ms: 2_000 })]);
  assert.equal(rows.length, 1);
  assert.deepEqual(quick.names, []);
});

test('checksTableOf: a quick check that refused once stays in the table', () => {
  const { rows, quick } = checksTableOf([row('build', 'land', 'merged', { p90Ms: 2_000, refused: 0.1 })]);
  assert.equal(rows.length, 1);
  assert.deepEqual(quick.names, []);
});

test('checksTableOf: a check with no time measured stays in the table', () => {
  assert.equal(checksTableOf([row('build', 'land', 'merged', { p90Ms: null })]).rows.length, 1);
});

test('checksTableOf: a quick name in two steps is named once, and its runs are summed', () => {
  const { quick } = checksTableOf([
    row('build', 'land', 'merged', { p90Ms: 1_000, count: 4 }),
    row('quick', 'land', 'merged', { p90Ms: 1_000, count: 6 }),
  ]);
  assert.deepEqual(quick, { names: ['merged'], runs: 10 });
});

test('alwaysQuick: under 10 seconds is quick, 10 seconds is not', () => {
  assert.equal(alwaysQuick('merged', 0, 9_999), true);
  assert.equal(alwaysQuick('merged', 0, 10_000), false);
});
