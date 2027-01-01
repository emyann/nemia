/**
 * A step's `view:` and its `gateView:` as the loader reads them (`parseWorkflow`): each read beside the step or its agent, kept on the
 * step's output and its own file on the step, the step's replacing its agent's whole, refused where it places no field of the step's
 * output, where the step declares none, where the agent does not let the step write an `output:`, and where a literal prop is not what
 * its part takes. The refusals of a view's nodes are proved (`contracts/view-refusals.contract.ts`); here is the wiring.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { fieldNodeOf } from 'objects';
import { parseAgent } from '../src/agents/agents.ts';
import { VIEW_MOST } from '../src/view/index.ts';
import { parseWorkflow } from '../src/workflow.ts';
import { refusedFor } from './assessed.ts';

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { report: { type: 'string' }, extra: { type: 'string' } },
  required: ['report', 'extra'],
  additionalProperties: false,
});

/** A schema of one field, `note`, which `SCHEMA` has not. */
const NOTE = JSON.stringify({
  type: 'object',
  properties: { note: { type: 'string' } },
  required: ['note'],
  additionalProperties: false,
});

/** A view with a root stack holding `children`, and the nodes `more`. */
const viewOf = (children: string[], more: Record<string, unknown> = {}) =>
  JSON.stringify({ root: 'root', elements: { root: { type: 'Stack', props: {}, children }, ...more } });

/** Reads `files` by name. */
const reading = (files: Record<string, string>) => (file: string) => files[file];

const STEP = '---\nkind: step\nplace: git\noutput: x.schema.json\nview: x.view.json\n---\nDo it.\n';

/** That loading refuses with a cause on `view`. */
const refusesView = (load: () => unknown) => assert.throws(load, refusedFor('Invalid', 'FieldValueInvalid', { field: 'view' }));

describe("a step's view", () => {
  test("is read beside the step, kept on its output with the file it names, and the step's own line is its `view`", () => {
    const step = parseWorkflow('a', STEP, reading({ 'x.schema.json': SCHEMA, 'x.view.json': viewOf(['field:report']) }));
    assert.equal(step.view, 'x.view.json');
    assert.equal(step.output?.view?.file, 'x.view.json');
    assert.deepEqual(step.output?.view?.spec.root, 'root');
  });
  test('REFUSED: a view that places a field the step does not declare', () =>
    refusesView(() => parseWorkflow('a', STEP, reading({ 'x.schema.json': SCHEMA, 'x.view.json': viewOf(['field:nope']) }))));
  test('REFUSED: a view on a step that declares no output', () =>
    refusesView(() =>
      parseWorkflow('a', '---\nkind: step\nplace: git\nview: x.view.json\n---\nDo it.\n', reading({ 'x.view.json': viewOf([]) })),
    ));
  test('REFUSED: a literal prop a part does not take, and accepted: the same prop bound to the output', () => {
    const group = (title: unknown) => ({ g: { type: 'Group', props: { title }, children: [] } });
    refusesView(() => parseWorkflow('a', STEP, reading({ 'x.schema.json': SCHEMA, 'x.view.json': viewOf(['g'], group(3)) })));
    const bound = parseWorkflow(
      'a',
      STEP,
      reading({ 'x.schema.json': SCHEMA, 'x.view.json': viewOf(['g'], group({ $state: '/output/report' })) }),
    );
    assert.equal(bound.output?.view?.spec.elements.g !== undefined, true);
  });
});

describe('a field whose name holds a slash or a tilde is bound by its JSON Pointer', () => {
  const load = (field: string, $state: string) => {
    const properties = { [field]: { type: 'array' } };
    const schema = JSON.stringify({ type: 'object', properties, required: [field], additionalProperties: false });
    const view = viewOf(['x'], { x: { type: 'List', props: { items: { $state } }, children: [] } });
    return parseWorkflow('a', STEP, reading({ 'x.schema.json': schema, 'x.view.json': view }));
  };
  for (const [field, path] of [
    ['a/b', '/output/a~1b'],
    ['a~b', '/output/a~0b'],
  ] as const)
    test(`${path} reads ${field}`, () => assert.ok(load(field, path).output?.view));
  test('REFUSED: /output/a/b, which reads nothing of a/b', () => refusesView(() => load('a/b', '/output/a/b')));
});

test('a view past the size a save takes is read from disk, or frozen with a run, as any other', () => {
  const long = { type: 'Prose', props: { text: 'x'.repeat(2 * VIEW_MOST) }, children: [] };
  const view = viewOf(['field:report', 'long'], { long });
  const step = parseWorkflow('a', STEP, reading({ 'x.schema.json': SCHEMA, 'x.view.json': view }));
  assert.deepEqual(step.output?.view?.spec.elements.long, long);
});

test('a prop 2,700 lists deep, which the stack held before its depth was limited, is still read', () => {
  const deep = { type: 'Json', props: { value: JSON.parse('['.repeat(2700) + ']'.repeat(2700)) as unknown }, children: [] };
  assert.ok(parseWorkflow('a', STEP, reading({ 'x.schema.json': SCHEMA, 'x.view.json': viewOf(['x'], { x: deep }) })).output?.view);
});

describe('REFUSED: an element that is no node, or that could hide a field, each a cause on `view`', () => {
  const prose = { type: 'Prose', props: { text: 'x' }, children: [] };
  const group = (title: unknown) => ({ type: 'Group', props: { title }, children: ['field:report'] });
  const ROWS: Record<string, unknown> = {
    'no children': { type: 'Prose', props: { text: 'x' } },
    'children that are no list': { ...prose, children: 'field:report' },
    'a child that is no key': { type: 'Stack', props: {}, children: [3] },
    'an element that is null': null,
    'an element that is a list': [],
    'no type': { props: {}, children: [] },
    'no props': { type: 'Stack', children: [] },
    'a required prop missing': { type: 'Group', props: {}, children: ['field:report'] },
    'a prop the part does not take': { ...prose, props: { text: 'x', color: 'red' } },
    'visible set': { ...prose, visible: false },
    'repeat set': { ...prose, repeat: { statePath: '/output/none' } },
    'a condition in a prop': group({ $cond: { $state: '/output/zzz' }, $then: 'a', $else: 'b' }),
    'a template in a prop': group({ $template: 'All of ${/output/zzz}' }),
    'an expression inside a value': { type: 'List', props: { items: [{ $state: '/output/report' }] }, children: [] },
    'a node that holds itself': { type: 'Stack', props: {}, children: ['x'] },
    'a prop 5,000 lists deep': { type: 'Json', props: { value: JSON.parse('['.repeat(5000) + ']'.repeat(5000)) }, children: [] },
    ...Object.fromEntries(
      ['constructor', 'prototype', '__proto__', 'toString'].map((prop) => [
        `a prop named ${prop}`,
        { ...prose, props: JSON.parse(`{"text":"x","${prop}":1}`) },
      ]),
    ),
  };
  for (const [row, element] of Object.entries(ROWS))
    test(row, () =>
      refusesView(() => parseWorkflow('a', STEP, reading({ 'x.schema.json': SCHEMA, 'x.view.json': viewOf(['x'], { x: element }) }))),
    );
});

describe('a node of `Items` names its items by keys its list declares', () => {
  const listed = (items: unknown) =>
    JSON.stringify({ type: 'object', properties: { found: { type: 'array', items } }, required: ['found'], additionalProperties: false });
  const named = {
    type: 'object',
    properties: { file: { type: 'string' }, kind: { type: 'string', enum: ['a'] } },
    required: ['file', 'kind'],
    additionalProperties: false,
  };
  const load = (name: string[], tag: string | null, items: unknown = named) => {
    const node = { type: 'Items', props: { items: { $state: '/output/found' }, name, tag }, children: [] };
    return parseWorkflow('a', STEP, reading({ 'x.schema.json': listed(items), 'x.view.json': viewOf(['x'], { x: node }) }));
  };
  test('accepted: keys it declares', () => {
    assert.ok(load(['file'], 'kind').output?.view);
    assert.ok(load([], null).output?.view);
  });
  test('REFUSED: a name or a tag no item declares', () => {
    refusesView(() => load(['path'], 'kind'));
    refusesView(() => load(['file'], 'state'));
  });
  describe('of items that may be one of several objects', () => {
    const TEXT = { type: 'string' };
    const one = (...keys: string[]) => ({
      type: 'object',
      properties: Object.fromEntries(keys.map((key) => [key, TEXT])),
      required: keys,
      additionalProperties: false,
    });
    const ROWS: Record<string, { items: unknown; declared: string }> = {
      'branches in branches': { items: { anyOf: [{ anyOf: [one('all', 'a'), one('all', 'b')] }, one('all', 'c')] }, declared: 'a' },
      'keys said beside the branches': { items: { ...named, anyOf: [{ required: ['file'] }, { required: ['kind'] }] }, declared: 'kind' },
    };
    for (const [row, { items, declared }] of Object.entries(ROWS))
      test(`${row}: accepted, a key one of them declares and those the default view picks; REFUSED, any other`, () => {
        const picked = fieldNodeOf({ name: 'found', schema: { type: 'array', items }, shape: null, value: [{}] }, []);
        assert.ok(picked?.type === 'Items' && Array.isArray(picked.props.name) && picked.props.name.length > 0);
        assert.ok(load(picked.props.name as string[], null, items).output?.view);
        assert.ok(load([declared], null, items).output?.view);
        refusesView(() => load(['path'], null, items));
      });
  });
});

describe("an agent's view and its step's", () => {
  const files = {
    'x.schema.json': SCHEMA,
    'agent.view.json': viewOf(['field:extra']),
    'step.view.json': viewOf(['field:report']),
  };
  const agentText = (overridable: string) =>
    `---\nrole: R\ndescription: D\noverridable: ${overridable}\noutput: x.schema.json\nview: agent.view.json\n---\nBe it.\n`;
  const agents = (overridable: string) => new Map([['rev', parseAgent('rev', agentText(overridable), reading(files))]]);
  const stepText = (view: boolean) => `---\nkind: step\nplace: git\nagent: rev\n${view ? 'view: step.view.json\n' : ''}---\n`;

  test("the agent's view is the step's where the step writes none, and the step's own replaces it whole", () => {
    const own = parseWorkflow('a', stepText(false), reading(files), agents('output'));
    assert.deepEqual(own.output?.view?.spec.elements.root, { type: 'Stack', props: {}, children: ['field:extra'] });
    const replaced = parseWorkflow('a', stepText(true), reading(files), agents('output'));
    assert.deepEqual(replaced.output?.view?.spec.elements.root, { type: 'Stack', props: {}, children: ['field:report'] });
    assert.equal(replaced.view, 'step.view.json');
  });
  test("an agent's view may place a field only its step declares, and is refused on a step that declares it not", () => {
    const held = { ...files, 'agent.view.json': viewOf(['field:note']), 'step.schema.json': NOTE };
    const agent = new Map([['rev', parseAgent('rev', agentText('output'), reading(held))]]);
    const adding = stepText(false).replace('agent: rev\n', 'agent: rev\noutput: step.schema.json\n');
    assert.equal(parseWorkflow('a', adding, reading(held), agent).output?.view?.file, 'agent.view.json');
    refusesView(() => parseWorkflow('a', stepText(false), reading(held), agent));
  });
  test("REFUSED: a step's view where its agent does not let it write an output", () =>
    assert.throws(
      () => parseWorkflow('a', stepText(true), reading(files), agents('fence')),
      refusedFor('Invalid', 'FieldValueInvalid', {}),
    ));
});

/** A schema with a field of every kind a gate's view tells apart: plain, a list, and each shape. */
const GATE_SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    report: { type: 'string' },
    risks: { type: 'array', items: { type: 'string' } },
    maybe: { anyOf: [{ type: 'array', items: { type: 'string' } }, { type: 'null' }] },
    open: { 'x-shape': 'questions' },
    changes: { 'x-shape': 'changes' },
    asks: { 'x-shape': 'asks' },
    caps: { 'x-shape': 'budgets' },
    cut: { 'x-shape': 'parts' },
  },
  required: ['report', 'risks', 'maybe', 'open', 'changes', 'asks', 'caps', 'cut'],
  additionalProperties: false,
});

/** Step `a` with the view `text` under `key`, its schema `GATE_SCHEMA`. */
const withKey = (key: 'view' | 'gateView', text: string, gated = true) =>
  parseWorkflow(
    'a',
    `---\nkind: step\nplace: git\n${gated ? 'gate: true\n' : ''}output: x.schema.json\n${key}: x.json\n---\nDo it.\n`,
    reading({ 'x.schema.json': GATE_SCHEMA, 'x.json': text }),
  );

const count = (field: string) => ({
  type: 'Count',
  props: { items: { $state: `/output/${field}` }, one: 'one', many: 'many' },
  children: [],
});
const first = (field: string, most: unknown = 3) => ({
  type: 'First',
  props: { title: 'Risks', items: { $state: `/output/${field}` }, most },
  children: [],
});

describe("the step's files, which a view places by a part of their own", () => {
  const files = (props: Record<string, unknown>) => viewOf(['f'], { f: { type: 'Files', props, children: [] } });
  const placed = files({ title: 'To look at' });
  for (const key of ['view', 'gateView'] as const) {
    test(`are accepted under a title in \`${key}\``, () =>
      assert.equal(withKey(key, placed).output?.[key]?.spec.elements.f !== undefined, true));
    for (const [row, props] of Object.entries({
      'a list of the output given as the files': { title: 'To look at', items: { $state: '/output/risks' } },
      'no title': {},
    }))
      test(`REFUSED in \`${key}\`: ${row}`, () =>
        assert.throws(() => withKey(key, files(props)), refusedFor('Invalid', 'FieldValueInvalid', { field: key })));
  }
});

describe('what only a gate asks, in either view', () => {
  const refused = (key: 'view' | 'gateView', text: string) =>
    assert.throws(() => withKey(key, text), refusedFor('Invalid', 'FieldValueInvalid', { field: key }));
  const written = viewOf(['field:open'], { 'field:open': { type: 'Json', props: { value: { $state: '/output/open' } }, children: [] } });
  for (const key of ['view', 'gateView'] as const)
    test(`REFUSED in \`${key}\`: a field a person answers, written out`, () => refused(key, written));
  test('REFUSED in `view`: the changed files, which only a gate asks about', () =>
    refused('view', viewOf(['f'], { f: { type: 'ChangedFiles', props: {}, children: [] } })));
});

/** That loading refuses with a cause on `gateView`. */
const refusesGateView = (load: () => unknown) => assert.throws(load, refusedFor('Invalid', 'FieldValueInvalid', { field: 'gateView' }));

describe("a step's gate view", () => {
  test('is read beside the step and kept on its output apart from its closeout view, and may leave fields out', () => {
    const step = withKey('gateView', viewOf(['field:report', 'n', 'r'], { n: count('maybe'), r: first('risks') }));
    assert.equal(step.gateView, 'x.json');
    assert.equal(step.output?.gateView?.file, 'x.json');
    assert.equal(step.output?.view, undefined);
  });
  test('is accepted on a step with no gate, which a start may give one, and may place the parts a step cuts', () =>
    assert.equal(withKey('gateView', viewOf(['field:cut']), false).output?.gateView?.file, 'x.json'));
  test('may place all a person answers there by name, in any order, and the changed files under a key of their own', () => {
    const placed = ['field:caps', 'field:open', 'f', 'field:asks', 'n', 'field:changes'];
    const view = viewOf(placed, { f: { type: 'ChangedFiles', props: {}, children: [] }, n: count('changes') });
    assert.notEqual(withKey('gateView', view).output?.gateView, undefined);
  });
  const REFUSED: Record<string, string> = {
    'a count of a text': viewOf(['n'], { n: count('report') }),
    'the first none of a list': viewOf(['r'], { r: first('risks', 0) }),
    'the first few by a part of one': viewOf(['r'], { r: first('risks', 1.5) }),
    'a field the step does not declare': viewOf(['field:nope']),
    'a count of a field the step does not declare': viewOf(['n'], { n: count('nope') }),
  };
  for (const [row, text] of Object.entries(REFUSED)) test(`REFUSED: ${row}`, () => refusesGateView(() => withKey('gateView', text)));
  test('REFUSED: on a step that declares no output', () =>
    refusesGateView(() =>
      parseWorkflow('a', '---\nkind: step\nplace: git\ngateView: x.json\n---\nDo it.\n', reading({ 'x.json': viewOf([]) })),
    ));
  test('REFUSED: a file that is not there', () =>
    assert.throws(
      () => parseWorkflow('a', STEP.replace('view: x.view.json', 'gateView: gone.json'), reading({ 'x.schema.json': SCHEMA })),
      refusedFor('Invalid', 'FieldValueNotFound', { field: 'gateView' }),
    ));
});

describe("the parts that show some of a list, in a closeout's view", () => {
  test('may count and cut a list under keys of their own, a shaped one too', () =>
    assert.notEqual(withKey('view', viewOf(['n', 'r'], { n: count('changes'), r: first('risks') })).output?.view, undefined));
  test('REFUSED: the first few in place of a field, which would hide the rest', () =>
    refusesView(() => withKey('view', viewOf(['field:risks'], { 'field:risks': first('risks') }))));
});

describe("an agent's gate view and its step's", () => {
  const files = {
    'x.schema.json': SCHEMA,
    'agent.view.json': viewOf(['field:extra']),
    'agent.gate.json': viewOf(['field:extra']),
    'step.gate.json': viewOf(['field:report']),
  };
  const agents = (overridable: string) =>
    new Map([
      [
        'rev',
        parseAgent(
          'rev',
          `---\nrole: R\ndescription: D\noverridable: ${overridable}\noutput: x.schema.json\nview: agent.view.json\ngateView: agent.gate.json\n---\nBe it.\n`,
          reading(files),
        ),
      ],
    ]);
  const stepText = (own: boolean) => `---\nkind: step\nplace: git\nagent: rev\n${own ? 'gateView: step.gate.json\n' : ''}---\n`;

  test("the agent's is the step's where the step writes none; the step's own replaces it, and leaves the agent's closeout view alone", () => {
    const hired = parseWorkflow('a', stepText(false), reading(files), agents('output'));
    assert.equal(hired.output?.gateView?.file, 'agent.gate.json');
    assert.equal(hired.gateView, undefined);
    const replaced = parseWorkflow('a', stepText(true), reading(files), agents('output'));
    assert.equal(replaced.output?.gateView?.file, 'step.gate.json');
    assert.equal(replaced.output?.view?.file, 'agent.view.json');
  });
  test("REFUSED: a step's own where its agent does not let it write an output", () =>
    assert.throws(
      () => parseWorkflow('a', stepText(true), reading(files), agents('fence')),
      refusedFor('Invalid', 'FieldValueInvalid', {}),
    ));
});
