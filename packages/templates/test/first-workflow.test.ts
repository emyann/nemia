/**
 * sdlc's first workflow as a factory gets it: applied with `firstWorkflow` set, its tree's wiring names that workflow for a first card,
 * which the factory then serves. Left at its default it names `quick` (`sdlc.test.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { copyOf, rendered, SDLC } from './template.ts';

const TREES = await rendered([{ name: 'chosen', template: copyOf(SDLC), sets: ['firstWorkflow=build'] }]);

test('firstWorkflow set renders that workflow into the wiring', () => {
  const { tree, conditions } = TREES.chosen ?? {};
  assert.ok(tree, `chosen was rendered: ${JSON.stringify(conditions)}`);
  const wiring = JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as { firstWorkflow?: string };
  assert.equal(wiring.firstWorkflow, 'build');
});
