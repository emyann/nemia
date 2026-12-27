/**
 * A served view read as chips (`viewChipsOf`, `src/view-chips.ts`): every node directly under the root that holds something is on exactly
 * one chip, and each chip's name and count. Which chip a node is on is proved (`contracts/view-chips.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { defaultViewOf, type ViewElement } from '../src/view.ts';
import { viewChipsOf } from '../src/view-chips.ts';

const LIST = { type: 'array', items: { type: 'object', properties: { file: { type: 'string' } } } };

const FIELDS = [
  { name: 'found', schema: { type: 'string' }, shape: null, value: 'Two rules disagree.' },
  { name: 'findings', schema: LIST, shape: null, value: [{ file: 'a.ts' }, { file: 'b.ts' }] },
  { name: 'safe', schema: { type: 'boolean' }, shape: null, value: false },
  { name: 'runs', schema: { type: 'integer' }, shape: null, value: 0 },
  { name: 'none', schema: LIST, shape: null, value: [] },
  { name: 'cut', schema: {}, shape: 'parts' as const, value: [{ name: 'one', title: 'One' }] },
  { name: 'risks', schema: { type: 'array', items: { type: 'string' } }, shape: null, value: ['a', 'b', 'c'] },
  { name: 'blank', schema: { type: 'string' }, shape: null, value: ' ' },
];
const OUTPUT = Object.fromEntries(FIELDS.map(({ name, value }) => [name, value]));
const DEFAULT = { source: 'default' as const, ...defaultViewOf(FIELDS, []) };

const group = (title: unknown, ...children: string[]) => ({ type: 'Group', props: { title }, children }) as ViewElement;

/** An authored view of the fields above: `elements` beside Nemia's node of each, under a root that holds `children`. */
const authored = (children: string[], elements: Record<string, ViewElement> = {}) => ({
  source: 'authored' as const,
  root: 'root',
  elements: { ...DEFAULT.elements, root: { type: 'Stack', props: {}, children } as ViewElement, ...elements },
});

describe('the default view', () => {
  test("its texts, yes or no's, numbers and plain lists share the first chip, a zero and a no among them, and each list of objects and shaped field has its own", () =>
    assert.deepEqual(viewChipsOf(DEFAULT, OUTPUT, 'review'), [
      { key: 'root', name: 'review', count: null, nodes: ['field:found', 'field:safe', 'field:runs', 'field:risks'] },
      { key: 'field:findings', name: 'findings', count: 2, nodes: ['field:findings'] },
      { key: 'field:cut', name: 'cut', count: 1, nodes: ['field:cut'] },
    ]));
  test('its first chip is the report where the step declares no thing or one a list is named for, by a name no other chip has, and is not there where nothing is on it', () => {
    assert.equal(viewChipsOf(DEFAULT, OUTPUT, null)[0]?.name, 'report');
    assert.deepEqual(
      viewChipsOf(DEFAULT, OUTPUT, 'findings').map((chip) => chip.name),
      ['report', 'findings', 'cut'],
    );
    const reports = [FIELDS[0], { ...FIELDS[1], name: 'report' }];
    for (const thing of [null, 'report'])
      assert.deepEqual(
        viewChipsOf({ source: 'default', ...defaultViewOf(reports, []) }, { ...OUTPUT, report: OUTPUT.findings }, thing).map(
          (chip) => chip.name,
        ),
        ['report 2', 'report'],
      );
    const lists = { source: 'default' as const, ...defaultViewOf(FIELDS.slice(1, 2), []) };
    assert.deepEqual(
      viewChipsOf(lists, OUTPUT, 'review').map((chip) => chip.name),
      ['findings'],
    );
  });
});

describe('an authored view', () => {
  test("each titled group is a chip by its title, in the view's order, and what stands beside them joins the first, a list of objects among it", () => {
    const view = authored(['shown', 'field:findings', 'bound', 'untitled', 'hollow'], {
      shown: group('What was found', 'field:found'),
      bound: group({ $state: '/output/found' }, 'field:safe'),
      untitled: group({ $state: '/output/blank' }, 'field:risks'),
      hollow: group('Nothing', 'field:none', 'field:blank'),
    });
    assert.deepEqual(viewChipsOf(view, OUTPUT, null), [
      { key: 'root', name: 'report', count: null, nodes: ['field:findings', 'untitled'] },
      { key: 'shown', name: 'What was found', count: null, nodes: ['shown'] },
      { key: 'bound', name: 'Two rules disagree.', count: null, nodes: ['bound'] },
    ]);
  });
  test('a root that holds nothing is itself on the first chip', () => {
    const view = { source: 'authored' as const, root: 'only', elements: { only: DEFAULT.elements['field:found'] } };
    assert.deepEqual(viewChipsOf(view, OUTPUT, null), [{ key: 'only', name: 'report', count: null, nodes: ['only'] }]);
  });
  test('a part that reads no field, as the files the step handed on, is on the first chip', () => {
    const view = authored(['files'], { files: { type: 'Files', props: { title: 'To look at' }, children: [] } });
    assert.deepEqual(viewChipsOf(view, OUTPUT, null)[0]?.nodes, ['files']);
  });
});
