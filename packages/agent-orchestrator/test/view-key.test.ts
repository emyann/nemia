/**
 * A step's `view:` as the loader reads it (`parseWorkflow`): read beside the step or its agent, kept on the step's output and its own
 * file on the step, the step's replacing its agent's whole, refused where it places no field of the step's output, where the step declares
 * none, where the agent does not let the step write an `output:`, and where a literal prop is not what its part takes. The refusals of a
 * view's nodes are proved (`contracts/view-refusals.contract.ts`); here is the wiring.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { parseAgent } from '../src/agents/agents.ts';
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
  };
  for (const [row, element] of Object.entries(ROWS))
    test(row, () =>
      refusesView(() => parseWorkflow('a', STEP, reading({ 'x.schema.json': SCHEMA, 'x.view.json': viewOf(['x'], { x: element }) }))),
    );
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
