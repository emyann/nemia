/**
 * A view's node read back over the closeout's output (`partPropsOf`, `src/view.ts`): what each part takes from the field its node names,
 * and null, never a throw, where the output does not hold it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FIELD_SHAPES, type FieldShape } from '../src/words.ts';
import { defaultViewOf, fieldNodeOf, fieldWords, partPropsOf, shapePartOf } from '../src/view.ts';

const VALUES: Record<string, { schema: unknown; shape?: 'parts' | 'changes' | 'link'; value: unknown; takes: unknown }> = {
  text: { schema: { type: 'string' }, value: 'said', takes: { text: 'said' } },
  'a/b~c': { schema: { type: 'string' }, value: 'escaped', takes: { text: 'escaped' } },
  count: { schema: { type: 'integer' }, value: 5, takes: { value: '5' } },
  no: { schema: { type: 'boolean', description: 'safe' }, value: false, takes: { value: false, note: 'safe' } },
  bound: { schema: { type: 'object' }, value: { $state: '/output/text' }, takes: { value: { $state: '/output/text' } } },
  pr: { schema: {}, shape: 'link', value: 'https://x.test', takes: { href: 'https://x.test' } },
  cut: { schema: {}, shape: 'parts', value: [{ name: 'a', title: 'A' }], takes: { parts: [{ name: 'a', title: 'A', after: [] }] } },
  changes: {
    schema: {},
    shape: 'changes',
    value: [{ name: 'c', body: 'first\nsecond' }],
    takes: { items: [{ name: 'c', action: '', title: 'first', labels: [] }] },
  },
};

const OUTPUT = Object.fromEntries(Object.entries(VALUES).map(([name, { value }]) => [name, value]));

const VIEW = defaultViewOf(
  Object.entries(VALUES).map(([name, { schema, shape, value }]) => ({ name, schema, shape: shape ?? null, value })),
  [],
);

test('each part takes its props from the output its node names, a value that looks like a binding read as the value it is', () => {
  for (const [name, { takes }] of Object.entries(VALUES)) {
    const node = VIEW.elements[`field:${name}`];
    assert.ok(node, name);
    assert.deepEqual(partPropsOf(node, OUTPUT), takes, name);
  }
});

test('a node whose field the output does not hold, or holds as something its part does not take, reads as null', () => {
  for (const name of ['text', 'count', 'no', 'bound', 'pr', 'cut']) {
    const node = VIEW.elements[`field:${name}`];
    assert.ok(node, name);
    assert.equal(partPropsOf(node, {}), null, name);
  }
  const deep = { type: 'Prose' as const, props: { text: { $state: '/output/text/deeper' } } };
  assert.equal(partPropsOf(deep, OUTPUT), null, 'a path under a text');
});

test('a count and the first few read their list beside the words they were given, an empty list too, and null where it is no list', () => {
  const items = { $state: '/output/risks' };
  const count = { type: 'Count' as const, props: { items, one: 'risk', many: 'risks' } };
  const first = { type: 'First' as const, props: { title: 'Risks', items, most: 3 } };
  for (const risks of [['a', { b: 1 }], []]) {
    assert.deepEqual(partPropsOf(count, { risks }), { items: risks, one: 'risk', many: 'risks' });
    assert.deepEqual(partPropsOf(first, { risks }), { title: 'Risks', items: risks, most: 3 });
  }
  for (const risks of ['a', 3, null, { length: 2 }]) {
    assert.equal(partPropsOf(count, { risks }), null);
    assert.equal(partPropsOf(first, { risks }), null);
  }
});

test('the items read their list beside the keys that name and tag one, and null where one of the list is no object', () => {
  const list = { type: 'array', items: { type: 'object', properties: { file: { type: 'string' }, line: { type: 'integer' } } } };
  const node = defaultViewOf([{ name: 'found', schema: list, shape: null, value: [{ file: 'a.ts', line: 3 }] }], []).elements[
    'field:found'
  ];
  assert.ok(node);
  assert.deepEqual(node.props, { items: { $state: '/output/found' }, name: ['file', 'line'], tag: null });
  assert.deepEqual(partPropsOf(node, { found: [{ file: 'a.ts' }] }), { items: [{ file: 'a.ts' }], name: ['file', 'line'], tag: null });
  assert.equal(partPropsOf(node, { found: [{ file: 'a.ts' }, 'b.ts'] }), null);
  assert.equal(partPropsOf(node, { found: 'a.ts' }), null);
});

test("the step's files take a title written or bound, and read as null where the bound title is no text", () => {
  const titled = (title: string | { $state: string }) => ({ type: 'Files' as const, props: { title } });
  assert.deepEqual(partPropsOf(titled('To look at'), {}), { title: 'To look at' });
  assert.deepEqual(partPropsOf(titled({ $state: '/output/name' }), { name: 'Shots' }), { title: 'Shots' });
  assert.equal(partPropsOf(titled({ $state: '/output/name' }), { name: 3 }), null);
});

test('a name is read as lower-case words, split by its letters', () => {
  const rows: ReadonlyArray<[string, string]> = [
    ['workedOut', 'worked out'],
    ['Queued', 'queued'],
    ['MergeConflict', 'merge conflict'],
    ['CIFailed', 'ci failed'],
    ['Position3', 'position3'],
    ['HTTP2Error', 'http2 error'],
  ];
  for (const [name, words] of rows) assert.equal(fieldWords(name), words);
});

/** A value of each shape that its part reads. */
const SHAPED: Record<FieldShape, unknown> = {
  questions: [{ title: 'Which?', body: '', options: [], recommended: null, multiple: false }],
  budgets: [{ step: 'review', usd: 1, why: 'as before' }],
  parts: [{ name: 'a', title: 'A', after: [] }],
  changes: [{ name: 'c', action: 'create', body: 'first', labels: [] }],
  asks: [{ kind: 'do', name: 'sign', what: 'Sign it' }],
  link: 'https://x.test',
  commit: 'abc123',
};

test('a field of each shape is drawn by the part its shape is said to have', () => {
  for (const shape of FIELD_SHAPES) {
    const node = fieldNodeOf({ name: 'f', schema: {}, shape, value: SHAPED[shape] }, shape === 'questions' ? ['f'] : []);
    assert.equal(node?.type, shapePartOf(shape), shape);
  }
});
