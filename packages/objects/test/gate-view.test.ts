/**
 * A gate's view filled for one closeout (`src/gate-view.ts`). The verifier reads neither a loop nor a `reduce` over the list it reads, so
 * `gateDrawnTestedSpec` states the laws of which nodes are drawn and each holds here on every small view: a root, a group and two leaves,
 * each reading nothing, an empty field or a held one. What a node reads of a closeout, and the record the door gives, is the wiring.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { gateDrawnTestedSpec, type GateNode, type GateReads } from '../contracts/gate-view.contract.ts';
import { gateDrawnOf, gateViewOf } from '../src/gate-view.ts';
import { fieldNodeOf } from '../src/view.ts';
import type { FieldShape } from '../src/words.ts';

const laws = Object.entries(gateDrawnTestedSpec.ensures).map(
  ([name, law]) => [name, holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean] as const,
);

const READS: GateReads[] = ['none', 'empty', 'held'];

/** The children a root may list, the last a key no node has, as a field placed by name that holds nothing. */
const ROOT_CHILDREN = [[], ['a'], ['g'], ['a', 'g'], ['g', 'b'], ['a', 'b'], ['gone'], ['gone', 'g']];

/** The children the group may list. */
const GROUP_CHILDREN = [[], ['b'], ['a', 'b'], ['gone']];

/** Every small view: each way of listing, under each way the four nodes read. */
const VIEWS: GateNode[][] = ROOT_CHILDREN.flatMap((root) =>
  GROUP_CHILDREN.flatMap((group) =>
    READS.flatMap((ofRoot) =>
      READS.flatMap((ofGroup) =>
        READS.flatMap((ofA) =>
          READS.map((ofB) => [
            { key: 'root', children: root, reads: ofRoot },
            { key: 'g', children: group, reads: ofGroup },
            { key: 'a', children: [], reads: ofA },
            { key: 'b', children: [], reads: ofB },
          ]),
        ),
      ),
    ),
  ),
);

test('every law holds of the nodes drawn, for every small view', () => {
  for (const nodes of VIEWS) {
    const output = gateDrawnOf('root', nodes);
    const broken = laws.filter(([, law]) => !law({ input: ['root', nodes], output })).map(([name]) => name);
    assert.deepEqual(broken, [], JSON.stringify(nodes));
  }
});

/** The fields of `output` as the door takes them, each with Nemia's node. */
const fieldsOf = (output: Record<string, unknown>, shapes: Record<string, FieldShape> = {}) =>
  Object.entries(output).map(([name, value]) => ({
    name,
    node: fieldNodeOf(
      { name, schema: { type: typeof value === 'object' ? 'array' : typeof value }, shape: shapes[name] ?? null, value },
      [],
    ),
  }));

/** A view of a stack holding `children`, and the nodes `more`. */
const viewOf = (children: string[], more: Record<string, unknown> = {}) => ({
  root: 'root',
  elements: { root: { type: 'Stack', props: {}, children }, ...more },
});

/** The keys of what is drawn of `view` over `output`; null for a view that draws nothing. */
const drawn = (
  view: ReturnType<typeof viewOf>,
  output: Record<string, unknown>,
  shapes: Record<string, FieldShape> = {},
  handed = false,
) => {
  const filled = gateViewOf(view, fieldsOf(output, shapes), output, handed);
  return filled === null ? null : Object.keys(filled.elements).sort();
};

const prose = (field: string) => ({ type: 'Prose', props: { text: { $state: `/output/${field}` } }, children: [] });

describe('what a closeout gives a gate view to draw', () => {
  for (const nothing of [null, '', '  ', [], {}])
    test(`${JSON.stringify(nothing)} is nothing: the node that reads it is left out, and the rest drawn`, () =>
      assert.deepEqual(drawn(viewOf(['x', 'y'], { x: prose('a'), y: prose('b') }), { a: nothing, b: 'said' }), ['root', 'y']));
  for (const something of [0, false])
    test(`${String(something)} is something`, () => assert.deepEqual(drawn(viewOf(['field:a']), { a: something }), ['field:a', 'root']));
  test("a field placed by name is drawn by Nemia's node, a cut's parts among them, and a field left out is not added", () => {
    const output = { cut: [{ name: 'one', title: 'One', after: [] }], other: 'x' };
    const filled = gateViewOf(viewOf(['field:cut']), fieldsOf(output, { cut: 'parts' }), output, false);
    assert.deepEqual(filled, {
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['field:cut'] },
        'field:cut': { type: 'Parts', props: { parts: { $state: '/output/cut' } }, children: [] },
      },
    });
  });
  test('a node left out is taken from the children of the one that held it', () => {
    const output = { a: null, b: 'said' };
    assert.deepEqual(gateViewOf(viewOf(['field:a', 'field:b']), fieldsOf(output), output, false)?.elements.root, {
      type: 'Stack',
      props: {},
      children: ['field:b'],
    });
  });
  test('a view that finds nothing held is none: the gate keeps its plain form', () => {
    const words = { type: 'Prose', props: { text: 'Read this.' }, children: [] };
    assert.equal(gateViewOf(viewOf(['w', 'field:a'], { w: words }), fieldsOf({ a: null }), { a: null }, false), null);
  });
});

describe("the step's files in a gate view, which its output does not hold", () => {
  const files = { type: 'Files', props: { title: 'To look at' }, children: [] };
  const group = { type: 'Group', props: { title: 'Files' }, children: ['files'] };
  test('a view of the files alone is drawn where the step handed one on, and is none where it handed on none', () => {
    const view = viewOf(['field:a', 'files'], { files });
    assert.deepEqual(drawn(view, { a: null }, {}, true), ['files', 'root']);
    assert.equal(drawn(view, { a: null }, {}, false), null);
  });
  test('with no file, the part and the group that held it alone are left out beside a held field', () =>
    assert.deepEqual(drawn(viewOf(['field:a', 'group'], { group, files }), { a: 'said' }, {}, false), ['field:a', 'root']));
  test('a field called `files` is not what the part reads', () =>
    assert.equal(drawn(viewOf(['files'], { files }), { files: ['a.png'] }, {}, false), null));
});
