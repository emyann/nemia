/**
 * The cards a step signs off with, as data (`cards.ts`): the `x-shape` marker the output-schema loader expands to `CARDS_SCHEMA`,
 * the strict decoder (`cardsOf`), and a closeout whose cards a card node cannot act on refused back to its session
 * (`closeoutRefusals`), by the verb of the node that reads the field. What a node does to a card that reads is the contract's
 * (`contracts/card-act.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Closeout } from '../closeout/closeout.ts';
import { closeoutRefusals, expandShapes } from '../question/question.ts';
import { parseWorkflow } from '../workflow.ts';
import { CARDS_SCHEMA, cardFields, cardsOf } from './cards.ts';

const design = parseWorkflow('design', '---\nkind: step\nplace: git\noutput: design.schema.json\n---\nCut it.\n', () =>
  JSON.stringify({
    type: 'object',
    properties: { cards: { 'x-shape': 'cards', description: 'd' } },
    required: ['cards'],
    additionalProperties: false,
  }),
);

const node = (verb: string) =>
  parseWorkflow('act', `---\nkind: card\nplace: git\nafter: design\ncard: ${verb}\nforEach: design.cards\n---\nact\n`);

const card = (name: string, over: object = {}) => ({
  name,
  resourceVersion: null,
  body: 'Do it.',
  labels: [] as string[],
  files: [] as string[],
  ...over,
});

/** A closeout of design giving `cards`, flat as a harness gives it under `output`. */
const giving = (cards: unknown) => ({ outcome: 'done', summary: 's', artifacts: [], output: { cards } }) satisfies Closeout;

const refusedBy = (verb: string, cards: unknown) => closeoutRefusals(design, giving(cards), [design, node(verb)]).length;

describe('the `cards` shape of a step’s `output:`', () => {
  test('the marker expands to CARDS_SCHEMA, strict, and the step declares one field of it', () => {
    const expanded = expandShapes({ cards: { 'x-shape': 'cards', description: 'd' } });
    assert.ok('properties' in expanded);
    assert.deepEqual(expanded.shapes, { cards: 'cards' });
    assert.equal(CARDS_SCHEMA.items.additionalProperties, false);
    assert.deepEqual(cardFields(design), ['cards']);
  });
  test('a list of well-formed cards, and an empty one, decode', () => {
    assert.ok(Array.isArray(cardsOf([card('a'), card('b', { resourceVersion: '3', body: null, labels: ['a=b', 'c-'] })])));
    assert.deepEqual(cardsOf([]), []);
    assert.deepEqual(cardsOf([card('a', { files: ['shot.png'] })]), [card('a', { files: ['shot.png'] })]);
  });
  test('a closeout frozen before files still reads: its cards carry none, and its schema still declares a field of cards', () => {
    const { files: _none, ...former } = card('a');
    assert.deepEqual(cardsOf([former]), [card('a')]);
    const { files: _schema, ...properties } = CARDS_SCHEMA.items.properties;
    const frozen = parseWorkflow('design', '---\nkind: step\nplace: git\noutput: design.schema.json\n---\nCut it.\n', () =>
      JSON.stringify({
        type: 'object',
        properties: {
          cards: { ...CARDS_SCHEMA, items: { ...CARDS_SCHEMA.items, properties, required: ['name', 'resourceVersion', 'body', 'labels'] } },
        },
        required: ['cards'],
        additionalProperties: false,
      }),
    );
    assert.deepEqual(cardFields(frozen), ['cards']);
  });
  for (const [name, value] of [
    ['a value that is no list', 'a'],
    ['a card with an extra key', [{ ...card('a'), extra: 1 }]],
    ['a card with a key short', [{ name: 'a', body: 'x', labels: [] }]],
    ['a card whose labels are no list of text', [card('a', { labels: 'a=b' })]],
    ['a card whose body is a number', [card('a', { body: 3 })]],
    ['a card whose files are no list of text', [card('a', { files: [3] })]],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.ok('error' in cardsOf(value)));
  }
});

describe('closeoutRefusals refuses cards the node that reads them cannot act on', () => {
  for (const [name, verb, cards] of [
    ['a create of two cards named alike', 'create', [card('a'), card('a')]],
    ['a create whose name is no lowercase word', 'create', [card('Not A Word')]],
    ['a create with no body', 'create', [card('a', { body: null })]],
    ['a create with a version', 'create', [card('a', { resourceVersion: '2' })]],
    ['a create that removes a label', 'create', [card('a', { labels: ['area-'] })]],
    ['a label edit that is none', 'create', [card('a', { labels: ['area'] })]],
    ['a patch with no version', 'patch', [card('a', { body: null })]],
    ['a delete with no version', 'delete', [card('a', { body: null })]],
    ['a card with an extra key', 'patch', [{ ...card('a', { resourceVersion: '1' }), extra: 1 }]],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.equal(refusedBy(verb, cards), 1));
  }
  test('cards that fit their node, a body-less patch and an empty list are taken', () => {
    assert.equal(refusedBy('create', [card('a', { labels: ['area=x'] }), card('b')]), 0);
    assert.equal(refusedBy('patch', [card('a', { resourceVersion: '4', body: null, labels: ['ready-'] })]), 0);
    assert.equal(refusedBy('delete', [card('a', { resourceVersion: '4', body: null })]), 0);
    assert.equal(refusedBy('create', []), 0);
  });
});
