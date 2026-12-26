/** A closeout's view as it is served (view.ts): its nodes name their fields, a stray node left out. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { defaultViewOf, fieldKey, fieldNodeOf } from 'objects';
import { viewServed } from './view.ts';

const OUTPUT = { found: 'Two rules disagree.', safe: true, rows: [{ step: 'review', opened: 4 }], odd: [1, 'two'] };

const FIELDS = [
  { name: 'found', schema: { type: 'string' }, shape: null, value: OUTPUT.found },
  { name: 'safe', schema: { type: 'boolean', description: 'no change widens access' }, shape: null, value: OUTPUT.safe },
  { name: 'rows', schema: { type: 'array', items: { type: 'object' } }, shape: null, value: OUTPUT.rows },
  { name: 'odd', schema: { type: 'array' }, shape: null, value: OUTPUT.odd },
  { name: 'unset', schema: { type: 'string' }, shape: null, value: undefined },
];

test('the default view is served as it was built: each given field its part, in order, a field not given left out', () => {
  const built = defaultViewOf(FIELDS, []);
  const served = viewServed(built, OUTPUT);
  assert.deepEqual(served, built);
  assert.deepEqual(served?.elements.root?.children, ['field:found', 'field:safe', 'field:rows', 'field:odd']);
  assert.deepEqual(
    Object.values(served?.elements ?? {}).map((node) => node.type),
    ['Stack', 'Prose', 'YesNo', 'Items', 'Json'],
  );
  assert.deepEqual(served?.elements['field:safe']?.props, { value: { $state: '/output/safe' }, note: 'no change widens access' });
});

test('a view names each field and repeats none of what it holds, however long and whatever part draws it', () => {
  const said = 'Two rules a step reads cannot both be followed. '.repeat(420);
  const given: Record<string, unknown> = {
    'found/all~': said,
    runs: 5,
    rows: [{ said }],
    changes: [{ name: 'ship', action: 'patch', body: said }],
    cut: [{ name: 'one', title: said, after: [] }],
    odd: [1, said],
  };
  const schemaOf: Record<string, unknown> = {
    'found/all~': { type: 'string' },
    runs: { type: 'integer' },
    rows: {
      type: 'array',
      items: { type: 'object', properties: { said: { type: 'string' }, runs: { type: 'integer' }, kind: { type: 'string', enum: ['a'] } } },
    },
  };
  const shapes = { changes: 'changes', cut: 'parts' } as const;
  const fields = Object.entries(given).map(([name, value]) => ({
    name,
    schema: schemaOf[name] ?? { type: 'array' },
    shape: shapes[name as keyof typeof shapes] ?? null,
    value,
  }));
  const nodes = fields.map((field) => ({ name: field.name, node: fieldNodeOf(field, []) }));
  const served = viewServed(defaultViewOf(fields, []), given, nodes);
  assert.ok(said.length > 20_000 && JSON.stringify(served).length < 1000, 'five copies of the text would be 100 KB');
  assert.deepEqual(
    Object.keys(given).map((name) => [served?.elements[fieldKey(name)]?.type, served?.elements[fieldKey(name)]?.props]),
    [
      ['Prose', { text: { $state: '/output/found~1all~0' } }],
      ['Figure', { value: { $state: '/output/runs' } }],
      ['Items', { items: { $state: '/output/rows' }, name: ['said', 'runs'], tag: 'kind' }],
      ['Changes', { items: { $state: '/output/changes' } }],
      ['Parts', { parts: { $state: '/output/cut' } }],
      ['Json', { value: { $state: '/output/odd' } }],
    ],
  );
});

test('a node its part refuses is the field as JSON, one of no part and one that acts are left out, the rest served', () => {
  const view = {
    root: 'root',
    elements: {
      root: { type: 'Stack', props: {}, children: ['field:found', 'chart', 'press', 'field:safe'] },
      'field:found': { type: 'Prose', props: { text: 7 }, children: [] },
      chart: { type: 'Chart', props: {}, children: [] },
      press: { type: 'Prose', props: { text: 'x' }, children: [], on: { press: { action: 'setState', params: {} } } },
      'field:safe': { type: 'YesNo', props: { value: { $state: '/output/safe' }, note: null }, children: [] },
    },
  };
  const served = viewServed(view, OUTPUT);
  assert.deepEqual(served?.elements.root?.children, ['field:found', 'field:safe']);
  assert.deepEqual(served?.elements['field:found'], { type: 'Json', props: { value: { $state: '/output/found' } }, children: [] });
  assert.deepEqual(
    served?.elements['field:safe']?.props,
    { value: { $state: '/output/safe' }, note: null },
    'a binding is served as written',
  );
});

test('a view with no root is no view', () => {
  assert.equal(viewServed({ root: 'gone', elements: {} }, OUTPUT), null);
});

test('a group is served with its title and the nodes it holds, a title bound to the output served bound, and a group whose title is no text left out', () => {
  const view = (title: unknown) => ({
    root: 'root',
    elements: {
      root: { type: 'Stack', props: {}, children: ['field:found', 'group'] },
      group: { type: 'Group', props: { title }, children: ['field:safe'] },
      'field:found': { type: 'Prose', props: { text: { $state: '/output/found' } }, children: [] },
      'field:safe': { type: 'YesNo', props: { value: true, note: null }, children: [] },
    },
  });
  const served = viewServed(view('Findings'), OUTPUT);
  assert.deepEqual(served?.elements.group, { type: 'Group', props: { title: 'Findings' }, children: ['field:safe'] });
  assert.deepEqual(viewServed(view({ $state: '/output/found' }), OUTPUT)?.elements.group?.props, {
    title: { $state: '/output/found' },
  });
  assert.equal(viewServed(view(3), OUTPUT)?.elements.group, undefined, 'a title that is no text is left out');
});
