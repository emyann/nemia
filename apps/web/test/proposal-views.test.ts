import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { ProposedObject } from 'objects';
import { proposedSchemaOf, proposedViewsOf } from '../src/lib/proposalViews.ts';

/** A change of the object `kind` `name`, from `before` to `after`, as the fields of a proposal are read. */
const entry = (kind: ProposedObject['kind'], name: string, before: unknown, after: unknown) => ({
  object: { kind, verb: 'update', metadata: { name }, spec: {} } satisfies ProposedObject,
  read: 'ready' as const,
  before,
  after,
});
const file = (name: string, text: string) => ({ file: name, text });
const beside = (path: string, text: string) => ({ path, text });

test("an agent's view is one where its text changes, with the agent's schema, and not where it stays or goes", () => {
  const output = file('a.schema.json', 'SCHEMA');
  const before = { output, view: file('a.view.json', 'OLD'), gateView: file('a.gate.json', 'SAME') };
  const after = { output, view: file('a.view.json', 'NEW'), gateView: file('a.gate.json', 'SAME') };
  assert.deepEqual(proposedViewsOf([entry('Agent', 'scribe', before, after)]), [
    { object: 'scribe', step: null, view: 'view', text: 'NEW', schema: 'SCHEMA', filler: null },
  ]);
  assert.deepEqual(proposedViewsOf([entry('Agent', 'scribe', before, { output, view: null, gateView: null })]), []);
  assert.deepEqual(proposedViewsOf([entry('Agent', 'scribe', before, undefined)]), []);
  assert.equal(proposedViewsOf([entry('Agent', 'scribe', undefined, after)]).length, 2);
  assert.deepEqual(proposedViewsOf([{ ...entry('Agent', 'scribe', undefined, after), read: 'reading' }]), []);
});

test("a step's view says who fills the step: the agent it names, else its hire, and nobody where it runs a command", () => {
  const after = {
    nodes: [
      { name: 'plan', keys: { agent: 'implementer', gateView: 'plan.gate.json', output: 'plan.schema.json' }, body: '' },
      { name: 'build', keys: { view: 'build.view.json' }, body: '' },
      { name: 'count', keys: { run: 'node count.ts', view: 'count.view.json', output: 'count.schema.json' }, body: '' },
      { name: 'kept', keys: { view: 'kept.view.json' }, body: '' },
      { name: 'sent', file: '---\nkind: step\nagent: "reviewer"\nview: sent.view.json\n---\nview: not a key.\n' },
    ],
    files: [
      beside('plan.gate.json', 'PLAN'),
      beside('plan.schema.json', 'PLAN FIELDS'),
      beside('build.view.json', 'BUILD'),
      beside('count.view.json', 'COUNT'),
      beside('count.schema.json', 'COUNT FIELDS'),
      beside('kept.view.json', 'KEPT'),
      beside('sent.view.json', 'SENT'),
    ],
  };
  const before = { nodes: [after.nodes[3]], files: [beside('kept.view.json', 'KEPT')] };
  assert.deepEqual(proposedViewsOf([entry('Workflow', 'ship', before, after)]), [
    { object: 'ship', step: 'plan', view: 'gateView', text: 'PLAN', schema: 'PLAN FIELDS', filler: { kind: 'agent', name: 'implementer' } },
    { object: 'ship', step: 'build', view: 'view', text: 'BUILD', schema: null, filler: { kind: 'hire', name: 'ship.build' } },
    { object: 'ship', step: 'count', view: 'view', text: 'COUNT', schema: 'COUNT FIELDS', filler: null },
    { object: 'ship', step: 'sent', view: 'view', text: 'SENT', schema: null, filler: { kind: 'agent', name: 'reviewer' } },
  ]);
});

test('the fields of a proposed view are its agent and its step merged, or why there are none', () => {
  const agent = JSON.stringify({ type: 'object', properties: { notes: { type: 'string' } }, required: ['notes'] });
  const own = JSON.stringify({ type: 'object', properties: { link: { 'x-shape': 'link' } }, required: ['link'] });
  const read = proposedSchemaOf(agent, own);
  assert.deepEqual(read.schema?.required, ['notes', 'link']);
  assert.ok(proposedSchemaOf(null, null).trouble);
  assert.match(proposedSchemaOf('{', own).trouble ?? '', /line 1, column 2/);
});
