/**
 * The testing entry's helpers of the keyspace's own records refuse a key of a run's part, in the run's tables' layout and in the old one
 * alike: a test plants and reads a run's parts by their rows (`plantRun`, `plantAsk`, `plantMarker`, `plantClaim`, `plantForgetting`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { scratch } from 'test-kit/scratch';
import { dropRecord, keysUnder, plantRecord, recordRevision, recordText } from '../testing.ts';

const ROOT = scratch('wf-run-key-refused-');

const RUN_KEYS = [
  '/registry/runs/r-1',
  '/registry/runstatus/r-1',
  '/registry/run_forgetting/r-1',
  '/registry/claims/c-1',
  '/registry/asks/r-1/approve-plan-1',
  '/registry/runmarks/r-1/cancelled',
  '/registry/forgetting/r-1',
];

const HELPERS: ReadonlyArray<readonly [string, (key: string) => unknown]> = [
  ['plantRecord', (key) => plantRecord(ROOT, key, '{}')],
  ['recordText', (key) => recordText(ROOT, key)],
  ['recordRevision', (key) => recordRevision(ROOT, key)],
  ['keysUnder', (key) => keysUnder(ROOT, key)],
  ['dropRecord', (key) => dropRecord(ROOT, key)],
];

test.each(HELPERS)('REFUSED: %s at a key of a run part, in either layout', (_name, helper) => {
  for (const key of RUN_KEYS) assert.throws(() => helper(key), Error, key);
});

test('a key of no run part is planted, read and dropped', () => {
  plantRecord(ROOT, '/registry/proposals/acme/kept', '{}');
  assert.equal(recordText(ROOT, '/registry/proposals/acme/kept'), '{}');
  dropRecord(ROOT, '/registry/proposals/acme/kept');
  assert.equal(recordText(ROOT, '/registry/proposals/acme/kept'), undefined);
});
