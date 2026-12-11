/**
 * The parts a step signs off with, as data (`parts.ts`): the `x-shape` marker the output-schema loader expands to `PARTS_SCHEMA`, the
 * strict decoder (`partsOf`), and a closeout whose parts cannot be started refused back to its session (`closeoutRefusals`). The law
 * `partsRefusal` keeps is its contract's (`contracts/parts.contract.ts`), so a row here asserts only that the refusal reaches the closeout.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Closeout } from '../closeout/closeout.ts';
import { closeoutRefusals, expandShapes } from '../question/question.ts';
import { parseWorkflow } from '../workflow.ts';
import { PARTS_SCHEMA, partFields, partsOf } from './parts.ts';

const design = parseWorkflow('design', '---\nkind: step\nplace: git\noutput: design.schema.json\n---\nCut it.\n', () =>
  JSON.stringify({
    type: 'object',
    properties: { parts: { 'x-shape': 'parts', description: 'd' } },
    required: ['parts'],
    additionalProperties: false,
  }),
);

const part = (name: string, after: string[] = []) => ({ name, title: `area: ${name}`, brief: `Do ${name}.`, after });

/** A closeout of design giving `parts`, flat as a harness gives it under `output`. */
const giving = (parts: unknown) => ({ outcome: 'done', summary: 's', artifacts: [], output: { parts } }) satisfies Closeout;

describe('the `parts` shape of a step’s `output:`', () => {
  test('the marker expands to PARTS_SCHEMA, strict, and the step declares one field of it', () => {
    const expanded = expandShapes({ parts: { 'x-shape': 'parts', description: 'd' } });
    assert.ok('properties' in expanded);
    assert.deepEqual(expanded.shapes, { parts: 'parts' });
    assert.equal(PARTS_SCHEMA.items.additionalProperties, false);
    assert.deepEqual(partFields(design), ['parts']);
  });
  test('a list of well-formed parts, and an empty one, decode', () => {
    assert.ok(Array.isArray(partsOf([part('a'), part('b', ['a'])])));
    assert.deepEqual(partsOf([]), []);
  });
  for (const [name, value] of [
    ['a value that is no list', 'a'],
    ['a part with an extra key', [{ ...part('a'), extra: 1 }]],
    ['a part whose name is no lowercase word', [part('Not A Word')]],
    ['a part whose title runs over two lines', [{ ...part('a'), title: 'one\ntwo' }]],
    ['a part whose after is no list of names', [{ ...part('a'), after: 'b' }]],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.ok('error' in partsOf(value)));
  }
});

describe('closeoutRefusals refuses parts that cannot be started', () => {
  for (const [name, parts] of [
    ['two parts of one name', [part('a'), part('a')]],
    ['a part that needs one listed after it', [part('a', ['b']), part('b')]],
    ['a part that needs itself', [part('a', ['a'])]],
    ['a part that needs none that is listed', [part('a', ['zzz'])]],
    ['a part with an extra key', [{ ...part('a'), extra: 1 }]],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.equal(closeoutRefusals(design, giving(parts), [design]).length, 1));
  }
  test('parts each named once and needing earlier ones, and an empty list, are taken', () => {
    assert.deepEqual(closeoutRefusals(design, giving([part('a'), part('b', ['a'])]), [design]), []);
    assert.deepEqual(closeoutRefusals(design, giving([]), [design]), []);
  });
});
