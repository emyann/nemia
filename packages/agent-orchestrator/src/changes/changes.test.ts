/**
 * The changes a step signs off with, as data (`changes.ts`): the `x-shape` marker the output-schema loader expands to `CHANGES_SCHEMA`,
 * the strict decoder (`changesOf`), a closeout frozen under a card node's own verb, and a closeout whose changes an applying node cannot
 * carry out refused back to its session (`closeoutRefusals`), by each item's action. What a node does to a card that reads is the
 * contract's (`contracts/card-act.contract.ts`), and which items a person's choices apply is `contracts/change-choice.contract.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Closeout } from '../closeout/closeout.ts';
import { closeoutRefusals, expandShapes } from '../question/question.ts';
import { parseWorkflow } from '../workflow.ts';
import { CHANGES_SCHEMA, changeFields, changesOf } from './changes.ts';

const design = parseWorkflow('design', '---\nkind: step\nplace: git\noutput: design.schema.json\n---\nCut it.\n', () =>
  JSON.stringify({
    type: 'object',
    properties: { changes: { 'x-shape': 'changes', description: 'd' } },
    required: ['changes'],
    additionalProperties: false,
  }),
);

const change = (name: string, over: object = {}) => ({
  kind: 'Card',
  action: 'create',
  name,
  resourceVersion: null,
  body: 'Do it.',
  labels: [] as string[],
  files: [] as string[],
  workflow: null as string | null,
  ...over,
});

/** A closeout of design giving `changes`, flat as a harness gives it under `output`. */
const giving = (changes: unknown) => ({ outcome: 'done', summary: 's', artifacts: [], output: { changes } }) satisfies Closeout;

const proposal = (name: string, over: object = {}) => ({
  kind: 'Proposal',
  action: 'create',
  name,
  title: 'Say it well',
  body: null,
  applyAt: 'approval',
  objects: [{ kind: 'Agent', name: 'implementer', resourceVersion: '3', verb: 'update', spec: JSON.stringify({ keys: {} }) }],
  ...over,
});

const refused = (changes: unknown) => closeoutRefusals(design, giving(changes), [design]).length;

describe('the `changes` shape of a step’s `output:`', () => {
  test('the marker expands to CHANGES_SCHEMA, strict, and the step declares one field of it', () => {
    const expanded = expandShapes({ changes: { 'x-shape': 'changes', description: 'd' } });
    assert.ok('properties' in expanded);
    assert.deepEqual(expanded.shapes, { changes: 'changes' });
    assert.ok(CHANGES_SCHEMA.items.anyOf.every((item) => item.additionalProperties === false));
    assert.deepEqual(changeFields(design), ['changes']);
  });
  test('a list of well-formed changes, and an empty one, decode', () => {
    assert.ok(
      Array.isArray(changesOf([change('a'), change('b', { action: 'patch', resourceVersion: '3', body: null, labels: ['a=b', 'c-'] })])),
    );
    assert.deepEqual(changesOf([]), []);
    assert.deepEqual(changesOf([change('a', { files: ['shot.png'] })]), [change('a', { files: ['shot.png'] })]);
  });
  test('a definition item decodes with its spec read as an object, and is refused back where a proposal could not be filed from it', () => {
    const items = changesOf([proposal('wording')]);
    assert.ok(Array.isArray(items));
    assert.deepEqual(items[0]?.kind === 'Proposal' && items[0].objects[0]?.spec, { keys: {} });
    assert.equal(refused([proposal('wording')]), 0);
    const spec = (text: string | null) => [{ kind: 'Agent', name: 'a', resourceVersion: null, verb: null, spec: text }];
    assert.equal(refused([proposal('wording', { objects: spec('not json') })]), 1, 'a spec that is not JSON');
    assert.equal(refused([proposal('wording', { objects: spec('[1]') })]), 1, 'a spec that is not a JSON object');
    assert.equal(refused([proposal('wording', { title: 'one\ntwo' })]), 1, 'a title of two lines');
    assert.equal(refused([proposal('wording', { objects: [] })]), 1, 'a proposal of no object');
  });
  test('an item frozen before a card node said no verb reads with the verb of its node, with or without files', () => {
    const { kind: _k, action: _a, workflow: _w, ...former } = change('a');
    const { files: _f, ...older } = former;
    assert.deepEqual(changesOf([former], 'patch'), [change('a', { action: 'patch' })]);
    assert.deepEqual(changesOf([older], 'delete'), [change('a', { action: 'delete' })]);
    assert.ok('error' in changesOf([former]), 'with no verb of the node, an item with no action is no change');
  });
  test('a run started before an item named its workflow keeps its list: the schema it froze is the shape, and its items name none', () => {
    const { workflow: _w, ...before } = change('a');
    const [card, ...rest] = CHANGES_SCHEMA.items.anyOf;
    assert.ok(card && 'workflow' in card.properties);
    const { workflow: _s, ...properties } = card.properties;
    const required = card.required.filter((key) => key !== 'workflow');
    const schema = { ...CHANGES_SCHEMA, items: { anyOf: [{ ...card, properties, required }, ...rest] } };
    assert.ok(design.output);
    const frozen = { ...design, output: { ...design.output, schema: { ...design.output.schema, properties: { changes: schema } } } };
    assert.deepEqual(changeFields(frozen), ['changes']);
    assert.deepEqual(changesOf([before]), [change('a')]);
  });
  for (const [name, value] of [
    ['a value that is no list', 'a'],
    ['an item with an extra key', [{ ...change('a'), extra: 1 }]],
    ['an item with a key short', [{ name: 'a', body: 'x', labels: [] }]],
    ['an item with no action', [{ ...change('a'), action: 'file' }]],
    ['an item of a kind that is none', [{ ...change('a'), kind: 'Run' }]],
    ['an item whose labels are no list of text', [change('a', { labels: 'a=b' })]],
    ['an item whose body is a number', [change('a', { body: 3 })]],
    ['an item whose files are no list of text', [change('a', { files: [3] })]],
    ['an item whose workflow is a number', [change('a', { workflow: 3 })]],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.ok('error' in changesOf(value)));
  }
});

describe('closeoutRefusals refuses changes their action cannot carry out', () => {
  for (const [name, changes] of [
    ['two changes named alike', [change('a'), change('a')]],
    ['a create whose name is no lowercase word', [change('Not A Word')]],
    ['a create with no body', [change('a', { body: null })]],
    ['a create with a version', [change('a', { resourceVersion: '2' })]],
    ['a create that removes a label', [change('a', { labels: ['area-'] })]],
    ['a label edit that is none', [change('a', { labels: ['area'] })]],
    ['a workflow that is a path', [change('a', { workflow: '../build' })]],
    ['a patch with no version', [change('a', { action: 'patch', body: null })]],
    ['a delete with no version', [change('a', { action: 'delete', body: null })]],
    ['an item with an extra key', [{ ...change('a', { action: 'patch', resourceVersion: '1' }), extra: 1 }]],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.equal(refused(changes), 1));
  }
  test('changes that fit their action, a body-less patch and an empty list are taken', () => {
    assert.equal(refused([change('a', { labels: ['area=x'] }), change('b', { workflow: 'build' })]), 0);
    assert.equal(refused([change('a', { action: 'patch', resourceVersion: '4', body: null, labels: ['ready-'] })]), 0);
    assert.equal(refused([change('a', { action: 'delete', resourceVersion: '4', body: null })]), 0);
    assert.equal(refused([]), 0);
  });
});
