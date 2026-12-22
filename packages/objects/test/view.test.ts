/**
 * A view's node read back over the closeout's output (`partPropsOf`, `src/view.ts`): what each part takes from the field its node names,
 * and null, never a throw, where the output does not hold it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { defaultViewOf, partPropsOf } from '../src/view.ts';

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
