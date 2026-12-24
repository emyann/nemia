/**
 * What a program declares of the conditions it writes (`declaredProgram`): the `writes:` and the `states:` its factory declares for it,
 * found by the factory's name and its own, and none for a program the factory does not declare, one of another factory or a token that
 * names no factory.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { FactoryListing } from '../factory/factory.ts';
import { declaredProgram } from './condition.verb.ts';

const listing = [
  {
    name: 'mill',
    file: '/f/mill.json',
    volumes: [],
    workflows: [],
    hires: {},
    schedules: {},
    tree: '/trees/mill',
    programs: {
      'ci-writer': { run: 'node writer.ts', writes: ['ci', 'base-ci'], states: { ci: ['Queued', 'Passed'] } },
      quiet: { run: 'node quiet.ts', writes: [] },
    },
  },
] as unknown as FactoryListing[];

test('a declared program writes the conditions its writes: names in the states its states: gives, and one that declares none has none', () => {
  assert.deepEqual(declaredProgram(listing, 'mill', 'ci-writer'), { writes: ['ci', 'base-ci'], states: { ci: ['Queued', 'Passed'] } });
  assert.deepEqual(declaredProgram(listing, 'mill', 'quiet'), { writes: [], states: {} });
});

test('a program the factory does not declare, one of another factory and a token of no factory write nothing', () => {
  const none = { writes: [], states: {} };
  assert.deepEqual(declaredProgram(listing, 'mill', 'gone'), none);
  assert.deepEqual(declaredProgram(listing, 'other', 'ci-writer'), none);
  assert.deepEqual(declaredProgram(listing, null, 'ci-writer'), none);
});
