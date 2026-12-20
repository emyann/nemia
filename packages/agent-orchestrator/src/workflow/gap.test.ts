/**
 * A workflow with a gap is refused at load, naming the line to write or delete: each gap one fixture (`gapRefusal`), each handing of a
 * workflow node against the started workflow's page one fixture (`handingRefusal`), and a workflow that leaves none loads.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { parseFolder } from '../folder/folder.ts';
import { WorkflowError } from '../step/step.ts';
import { gapWorkflow } from './gap.ts';

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { k: { type: 'string', enum: ['one', 'two'] }, items: { 'x-shape': 'parts' } },
  required: ['k', 'items'],
  additionalProperties: false,
});

/** A node producing `thing`, whose closeout `schema.json` types. */
const makes = (thing: string, more = '') => `---\nkind: step\nplace: git\nproduces: ${thing}\noutput: schema.json\n${more}---\nDo it.\n`;

/** A node reading `things`, producing `thing` where given. */
const reads = (things: string[], thing?: string, more = '') =>
  thing === undefined
    ? `---\nkind: step\nplace: git\nconsumes: [${things.join(', ')}]\n${more}---\nDo it.\n`
    : makes(thing, `consumes: [${things.join(', ')}]\n${more}`);

/** A condition on `thing`'s field `k`, routing one to `a` and two to `b`. */
const routing = (thing: string, a: string, b: string) =>
  `---\nkind: condition\nplace: git\nroutes: { a: ${a}, b: ${b} }\nroute:\n  from: ${thing}.k\n  table:\n    one: a\n    two: b\n---\nRoute.\n`;

/** A workflow node starting `workflow`, handing `hands`. */
const starts = (workflow: string, hands: string[], more = '') =>
  `---\nkind: workflow\nplace: git\nworkflow: ${workflow}\n${hands.length ? `consumes: [${hands.join(', ')}]\n` : ''}${more}---\nStart.\n`;

const page = (lines: string) => `---\ndescription: A workflow.\n${lines}---\nBody.\n`;

/** The folder of `steps` read as a store reads it, its page `own`, the pages beside it `beside`. */
const load = (steps: Record<string, string>, own: string, beside: Record<string, string> = {}) =>
  parseFolder(
    Object.entries(steps).map(([name, text]) => [name, text] as const),
    (file) => (file === 'WORKFLOW.md' ? own : file.endsWith('.json') ? SCHEMA : undefined),
    undefined,
    undefined,
    undefined,
    undefined,
    (workflow) => beside[workflow],
  );

/** That loading `steps` is refused as a workflow, and what the refusal names. */
const refused = (run: () => unknown, ...named: string[]) =>
  assert.throws(
    run,
    (e: unknown) => e instanceof WorkflowError && named.every((n) => e.message.includes(n)),
    `refused naming ${named.join(', ')}`,
  );

const ROUTED = {
  first: makes('d'),
  decide: routing('d', 'left', 'right'),
  left: makes('t'),
  right: makes('u'),
};

describe('a gap in what a workflow hands on is refused at load', () => {
  test('what the page hands back, a node produces', () => {
    refused(() => load({ one: makes('x') }, page('handsBack: [ghost]\n')), 'ghost');
    load({ one: makes('x') }, page('handsBack: [x]\n'));
  });

  test('a field of a taken thing is no one schema', () => {
    refused(() => load({ one: reads(['x'], 'y'), fork: routing('x', 'one', 'one') }, page('takes:\n  x: {}\nhandsBack: [y]\n')), 'x');
  });

  test('a node reads what a route can skip the producer of', () => {
    const steps = { ...ROUTED, join: reads(['t'], 'v', 'after: [right]\n') };
    refused(() => load(steps, page('handsBack: [u, v]\n')), 'join', 't', 'left');
    load({ ...ROUTED, join: reads(['t'], 'v') }, page('handsBack: [u, v]\n'));
  });

  test('what a node produces, someone reads or the page hands back', () => {
    refused(() => load({ one: makes('x') }, page('')), 'one', 'x');
    load({ one: makes('x') }, page('handsBack: [x]\n'));
    load({ one: makes('x'), two: reads(['x'], 'y') }, page('handsBack: [y]\n'));
  });

  test('what a looping step produces, the step it runs again reads', () => {
    const loops = { one: makes('x'), two: reads(['x'], 'y', 'loop: one\n') };
    const again = JSON.stringify({
      type: 'object',
      properties: { again: { type: 'boolean' } },
      required: ['again'],
      additionalProperties: false,
    });
    parseFolder(
      Object.entries(loops).map(([name, text]) => [name, text] as const),
      (file) => (file === 'WORKFLOW.md' ? page('') : again),
    );
  });

  test('what the page takes, a node reads', () => {
    refused(() => load({ one: makes('y') }, page('takes:\n  x: {}\nhandsBack: [y]\n')), 'x');
    load({ one: reads(['x'], 'y') }, page('takes:\n  x: {}\nhandsBack: [y]\n'));
  });

  test('a node cannot produce what the page takes', () => {
    refused(() => load({ one: reads(['x'], 'x') }, page('takes:\n  x: {}\n')), 'takes:', 'x');
  });
});

test('a workflow whose conditions answer in more combinations than a load can judge is refused, naming the fix', () => {
  const conditions = Array.from({ length: 13 }, (_, i) => ({
    name: `c${i}`,
    after: [],
    routes: { a: [], b: [] },
  }));
  assert.throws(
    () => gapWorkflow(conditions, { takes: [], handsBack: [] }),
    (e: unknown) => {
      assert.ok(e instanceof WorkflowError);
      assert.deepEqual(
        e.causes.map(({ reason, field }) => [reason, field]),
        [['FieldValueInvalid', undefined]],
      );
      return true;
    },
  );
});

describe('a workflow node hands the workflow it starts what its page takes', () => {
  const made = { one: makes('y') };
  const handed = (hands: string[], beside: string, more = '', own = page('handsBack: [y]\n')) =>
    load({ ...made, go: starts('next', hands, more) }, own, { next: beside });

  test('a thing the started workflow takes is handed', () => {
    refused(() => handed([], page('takes:\n  y: {}\n')), 'go', 'y');
    handed(['y'], page('takes:\n  y: {}\n'));
  });

  test('a thing the started workflow does not take is not handed', () => {
    refused(() => handed(['y'], page('')), 'go', 'y');
  });

  test('an optional thing this workflow has is handed', () => {
    refused(() => handed([], page('takes:\n  y:\n    optional: true\n'), 'after: [one]\n'), 'go', 'y');
    handed(['y'], page('takes:\n  y:\n    optional: true\n'));
  });

  test('an optional thing only one route has is left to the node', () => {
    const steps = { ...ROUTED, go: starts('next', [], 'after: [left, right]\n') };
    load(steps, page('handsBack: [t, u]\n'), { next: page('takes:\n  t:\n    optional: true\n') });
  });

  test('each item of a forEach node is handed the same', () => {
    const list = `---\nkind: workflow\nplace: git\nworkflow: next\nforEach: y.items\n---\nStart.\n`;
    refused(() => load({ ...made, go: list }, page(''), { next: page('takes:\n  z: {}\n') }), 'go', 'z');
  });

  test('a workflow not found beside this one is judged where it starts', () => {
    load({ ...made, go: starts('elsewhere', ['y']) }, page(''), {});
  });
});
