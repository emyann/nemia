import assert from 'node:assert/strict';
import { test } from 'vitest';
import { outputSchemaMerged } from '../src/index.ts';

const agent = { type: 'object', properties: { notes: { type: 'string' }, link: { 'x-shape': 'link' } }, required: ['notes', 'link'] };
const own = { type: 'object', title: 'Its own', properties: { asks: { 'x-shape': 'asks' } }, required: ['asks'] };

test("a step's output is its agent's fields first, then its own, each required and no other taken", () => {
  const merged = outputSchemaMerged(agent, own);
  assert.deepEqual(merged, {
    type: 'object',
    title: 'Its own',
    properties: { ...agent.properties, ...own.properties },
    required: ['notes', 'link', 'asks'],
    additionalProperties: false,
  });
  assert.deepEqual(Object.keys(merged?.properties ?? {}), ['notes', 'link', 'asks']);
});

test('one side alone is that side, and neither is none', () => {
  assert.deepEqual(outputSchemaMerged(agent, undefined), { ...agent, additionalProperties: false });
  assert.deepEqual(outputSchemaMerged(undefined, own), { ...own, additionalProperties: false });
  assert.equal(outputSchemaMerged(undefined, undefined), undefined);
});
