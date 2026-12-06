/**
 * sdlc's required label keys as a factory gets them: applied with `requiredLabels` set, its tree's wiring holds the keys every card
 * carries, which listing a card then judges it by (the orchestrator's doors, tested there); applied with none, the wiring names none.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { copyOf, rendered, SDLC } from './template.ts';

const COPY = copyOf(SDLC);
const TREES = await rendered([
  { name: 'required', template: COPY, sets: ['requiredLabels=team stage'] },
  { name: 'plain', template: COPY },
]);

/** The wiring the render wrote into the tree of the factory `name`. */
const wiringOf = (name: string) => {
  const tree = TREES[name]?.tree;
  assert.ok(tree, `${name} was rendered: ${JSON.stringify(TREES[name]?.conditions)}`);
  return JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as { requiredLabels?: string[] };
};

test('requiredLabels set renders the keys every card carries into the wiring, in the order written', () => {
  assert.deepEqual(wiringOf('required').requiredLabels, ['team', 'stage']);
});

test('requiredLabels left empty, the default, renders none', () => {
  assert.equal('requiredLabels' in wiringOf('plain'), false);
});
