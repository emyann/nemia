/**
 * The conditions a program is bound to write (`declaredWrites`): the `writes:` its factory declares for it, found by the factory's name
 * and its own, and none for a program the factory does not declare, one of another factory or a token that names no factory.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { FactoryListing } from '../factory/factory.ts';
import { declaredWrites } from './condition.verb.ts';

const listing = [
  {
    name: 'mill',
    file: '/f/mill.json',
    volumes: [],
    workflows: [],
    hires: {},
    schedules: {},
    tree: '/trees/mill',
    programs: { 'ci-writer': { run: 'node writer.ts', writes: ['ci', 'base-ci'] }, quiet: { run: 'node quiet.ts', writes: [] } },
  },
] as FactoryListing[];

test('a declared program writes the conditions its writes: names, and a program that declares none writes none', () => {
  assert.deepEqual(declaredWrites(listing, 'mill', 'ci-writer'), ['ci', 'base-ci']);
  assert.deepEqual(declaredWrites(listing, 'mill', 'quiet'), []);
});

test('a program the factory does not declare, one of another factory and a token of no factory write nothing', () => {
  assert.deepEqual(declaredWrites(listing, 'mill', 'gone'), []);
  assert.deepEqual(declaredWrites(listing, 'other', 'ci-writer'), []);
  assert.deepEqual(declaredWrites(listing, null, 'ci-writer'), []);
});
