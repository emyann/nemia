/**
 * The table of the scales whose levels are fixed (`rankOn`, src/facts/rank.ts): every word `objects` says has its place, and which way each
 * scale goes. How a level is drawn is proved by contracts/rank.contract.ts.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { ACCESS_MODES, CATALOG_TRUSTS } from 'objects';
import { rankOn } from '../src/facts/rank.ts';

test('a catalog is ranked by how far it is vouched for, official the most', () => {
  assert.deepEqual(
    CATALOG_TRUSTS.map((trust) => [trust, rankOn('trust', trust)]),
    [
      ['official', { level: 3, of: 3 }],
      ['trusted', { level: 2, of: 3 }],
      ['unreviewed', { level: 1, of: 3 }],
    ],
  );
});

test('an access mode is ranked by how much it holds back, Enforce the most, and every mode has its place', () => {
  assert.deepEqual(
    ACCESS_MODES.map((mode) => [mode, rankOn('access', mode)]),
    [
      ['record', { level: 1, of: 2 }],
      ['refuse', { level: 2, of: 2 }],
    ],
  );
});

test('a folder is ranked by how much a run may do in it, worked on the most', () => {
  assert.deepEqual([rankOn('folder', 'rw').level, rankOn('folder', 'ro').level], [2, 1]);
});
