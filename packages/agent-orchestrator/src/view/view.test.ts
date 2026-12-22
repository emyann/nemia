/** A closeout's view as it is served (view.ts): the default view resolved as it was built, a stray node left out, a path read. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { defaultViewOf } from 'objects';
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
    ['Stack', 'Prose', 'YesNo', 'Table', 'Json'],
  );
  assert.deepEqual(served?.elements['field:safe']?.props, { value: true, note: 'no change widens access' });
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
  assert.deepEqual(served?.elements['field:found'], { type: 'Json', props: { value: OUTPUT.found }, children: [] });
  assert.deepEqual(served?.elements['field:safe']?.props, { value: true, note: null }, 'a path is read off the output');
});

test('a view with no root is no view', () => {
  assert.equal(viewServed({ root: 'gone', elements: {} }, OUTPUT), null);
});

test('a group is served with its title and the nodes it holds, a title bound to the output read off it, and a group with none is the field as JSON', () => {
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
  assert.deepEqual(viewServed(view({ $state: '/output/found' }), OUTPUT)?.elements.group?.props, { title: OUTPUT.found });
  assert.equal(viewServed(view(3), OUTPUT)?.elements.group, undefined, 'a title that is no text is left out');
});
