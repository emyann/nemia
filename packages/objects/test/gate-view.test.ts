/**
 * A gate's view filled for one closeout (`src/gate-view.ts`). The verifier reads neither a loop nor a `reduce` over the list it reads, so
 * `gateDrawnTestedSpec` states the laws of which nodes are drawn and each holds here on every small view: a root, a group and two leaves,
 * each reading nothing, an empty field or a held one, or showing one of two things approving acts on. What a node reads of a closeout, the
 * order of what is added and of the default view, which the verifier leaves `bounded`, and the record the door gives, are the wiring.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { gateDrawnTestedSpec, type GateNode, type GateReads } from '../contracts/gate-view.contract.ts';
import {
  defaultGateViewOf,
  filesHandedOf,
  gateDrawnOf,
  gateViewOf,
  gateWithAsked,
  type GateAsks,
  type GateFill,
} from '../src/gate-view.ts';
import { fieldNodeOf } from '../src/view.ts';
import type { FieldShape } from '../src/words.ts';

const laws = Object.entries(gateDrawnTestedSpec.ensures).map(
  ([name, law]) => [name, holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean] as const,
);

const READS: GateReads[] = ['none', 'empty', 'held'];

/** What a leaf may be: each way it reads, and, where it is held, one of two things approving acts on that it shows. */
const LEAVES: Pick<GateNode, 'reads' | 'shows'>[] = [
  ...READS.map((reads) => ({ reads, shows: null })),
  { reads: 'held', shows: 'x' },
  { reads: 'held', shows: 'y' },
];

/** The children a root may list, the last a key no node has, as a field placed by name that holds nothing. */
const ROOT_CHILDREN = [[], ['a'], ['g'], ['a', 'g'], ['g', 'b'], ['b', 'g'], ['a', 'b'], ['gone'], ['gone', 'g']];

/** The children the group may list. */
const GROUP_CHILDREN = [[], ['b'], ['a', 'b'], ['gone']];

/** Every small view: each way of listing, under each way the holders read and each leaf is. */
const VIEWS: GateNode[][] = ROOT_CHILDREN.flatMap((root) =>
  GROUP_CHILDREN.flatMap((group) =>
    READS.flatMap((ofRoot) =>
      READS.flatMap((ofGroup) =>
        LEAVES.flatMap((a) =>
          LEAVES.map((b) => [
            { key: 'root', children: root, reads: ofRoot, shows: null },
            { key: 'g', children: group, reads: ofGroup, shows: null },
            { key: 'a', children: [], ...a },
            { key: 'b', children: [], ...b },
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

/** The fields of `output` as a step declares them. */
const declaredOf = (output: Record<string, unknown>, shapes: Record<string, FieldShape> = {}) =>
  Object.entries(output).map(([name, value]) => ({
    name,
    schema: { type: typeof value === 'object' ? 'array' : typeof value },
    shape: shapes[name] ?? null,
    value,
  }));

/** The fields of `output` as the door takes them, each with Nemia's node. */
const fieldsOf = (output: Record<string, unknown>, shapes: Record<string, FieldShape> = {}, asked: string[] = []) =>
  declaredOf(output, shapes).map((field) => ({ name: field.name, node: fieldNodeOf(field, asked) }));

/** A picture handed on. */
const SHOT = [{ kind: 'image', name: 'page.png' }] as const;

/** A gate that asks nothing. */
const NOTHING: GateAsks = { questions: [], asks: [], files: false, changes: false, budgets: false };

/** What a view is filled from, over `output`, whatever else is given. */
const fillOf = (output: Record<string, unknown>, given: Partial<GateFill> = {}) =>
  ({
    fields: fieldsOf(output),
    output,
    handed: filesHandedOf([]),
    asks: NOTHING,
    ...given,
  }) satisfies GateFill;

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
  files: Parameters<typeof filesHandedOf>[0] = [],
) => {
  const filled = gateViewOf(view, fillOf(output, { fields: fieldsOf(output, shapes), handed: filesHandedOf(files) }));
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
    const filled = gateViewOf(viewOf(['field:cut']), fillOf(output, { fields: fieldsOf(output, { cut: 'parts' }) }));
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
    assert.deepEqual(gateViewOf(viewOf(['field:a', 'field:b']), fillOf(output))?.elements.root, {
      type: 'Stack',
      props: {},
      children: ['field:b'],
    });
  });
  test("a view that finds nothing held is none: the gate shows Nemia's", () => {
    const words = { type: 'Prose', props: { text: 'Read this.' }, children: [] };
    assert.equal(gateViewOf(viewOf(['w', 'field:a'], { w: words }), fillOf({ a: null })), null);
  });
});

describe("the step's files in a gate view, which its output does not hold", () => {
  const files = { type: 'Files', props: { title: 'To look at' }, children: [] };
  const group = { type: 'Group', props: { title: 'Files' }, children: ['files'] };
  test('a view of the files alone is drawn where the step handed one on, and is none where it handed on none', () => {
    const view = viewOf(['field:a', 'files'], { files });
    assert.deepEqual(drawn(view, { a: null }, {}, SHOT), ['files', 'root']);
    assert.equal(drawn(view, { a: null }), null);
  });
  test('with no file, the part and the group that held it alone are left out beside a held field', () =>
    assert.deepEqual(drawn(viewOf(['field:a', 'group'], { group, files }), { a: 'said' }), ['field:a', 'root']));
  test('a field called `files` is not what the part reads', () =>
    assert.equal(drawn(viewOf(['files'], { files }), { files: ['a.png'] }), null));
});

/** A step that asks everything a gate can, and what approving it acts on. */
const ASKED = {
  output: {
    why: 'Because.',
    steps: ['one', 'two'],
    open: [{ title: 'Which?' }],
    more: [{ title: 'When?' }],
    do: [{ kind: 'do', name: 'key' }],
    wait: [{ kind: 'wait', name: 'run' }],
    cards: [{ name: 'c' }],
    caps: [{ step: 'build', usd: 3 }],
  },
  shapes: { do: 'asks', wait: 'asks', cards: 'changes', caps: 'budgets' } satisfies Record<string, FieldShape>,
  asks: { questions: ['open', 'more'], asks: ['do'], files: true, changes: true, budgets: true },
};

/** What that step's gate is filled from, with `asks` in place of its own where given. */
const askedFill = (asks: GateAsks = ASKED.asks) =>
  fillOf(ASKED.output, { fields: fieldsOf(ASKED.output, ASKED.shapes, asks.questions as string[]), handed: filesHandedOf(SHOT), asks });

describe('what approving acts on, in a gate view', () => {
  const served = (children: string[], more: Record<string, unknown> = {}, asks?: GateAsks) => {
    const fill = askedFill(asks);
    const filled = gateViewOf(viewOf(children, more), fill);
    assert.ok(filled);
    return gateWithAsked(filled, fill).elements;
  };

  test('what a view leaves out is added at its end, in the order a gate asks it', () =>
    assert.deepEqual(served(['field:why']).root?.children, [
      'field:why',
      'changed-files',
      'field:do',
      'field:cards',
      'field:open',
      'field:more',
      'field:caps',
    ]));
  test('what a view places stays where its author placed it, in any order, and is not added again', () => {
    const more = { asked: { type: 'ChangedFiles', props: {}, children: [] } };
    const placed = ['field:caps', 'field:more', 'field:why', 'field:cards', 'asked', 'field:open', 'field:do'];
    assert.deepEqual(served(placed, more).root?.children, placed);
  });
  test('a node that only counts the questions shows none of them, so they are added', () => {
    const count = { type: 'Count', props: { items: { $state: '/output/open' }, one: 'question', many: 'questions' }, children: [] };
    assert.deepEqual(served(['n'], { n: count }, { ...NOTHING, questions: ['open'] }).root?.children, ['n', 'field:open']);
  });
  test("Nemia's node is drawn in place of one a frozen view writes out for a field a person answers", () =>
    assert.equal(
      served(['field:open'], { 'field:open': { type: 'Json', props: { value: { $state: '/output/open' } }, children: [] } })['field:open']
        ?.type,
      'Questions',
    ));
  test('changes another step lists, and budgets, are added under a key the view does not hold', () => {
    const fill = fillOf({ a: 'said' }, { asks: { ...NOTHING, changes: true, budgets: true } });
    const filled = gateViewOf(viewOf(['changes'], { changes: prose('a') }), fill);
    assert.ok(filled);
    const { elements } = gateWithAsked(filled, fill);
    assert.deepEqual(elements.root?.children, ['changes', 'asked:changes', 'budgets']);
    assert.deepEqual(elements['asked:changes'], { type: 'Changes', props: { items: null }, children: [] });
  });
  test('a field of asks that only waits is not drawn: what a run waits on is said beside the view', () =>
    assert.deepEqual(served(['field:wait', 'field:why'], {}, NOTHING).root?.children, ['field:why']));
});

describe('the view Nemia makes for a gate', () => {
  test('it holds everything asked and handed on, in one order, and nothing is left to add', () => {
    const fill = askedFill();
    const view = defaultGateViewOf(declaredOf(ASKED.output, ASKED.shapes), fill);
    assert.deepEqual(view.elements.root?.children, [
      'changed-files',
      'files',
      'field:do',
      'field:cards',
      'field:open',
      'field:more',
      'hands-on',
      'field:caps',
    ]);
    assert.equal(gateWithAsked(view, fill), view);
  });
  test('it places the files handed on only where a frame shows one, which a view that places them does not ask', () => {
    const findings = [{ kind: 'text', name: 'findings.json' }] as const;
    const fill = { ...askedFill(), handed: filesHandedOf(findings) };
    assert.ok(!Object.hasOwn(defaultGateViewOf(declaredOf(ASKED.output, ASKED.shapes), fill).elements, 'files'));
    assert.deepEqual(drawn(viewOf(['f'], { f: { type: 'Files', props: { title: 'Files' }, children: [] } }), {}, {}, findings), [
      'f',
      'root',
    ]);
  });
  test('it says the first text and a count for each list that holds something', () => {
    const output = { title: null, why: 'Because.', then: 'More.', openRisks: ['a', 'b'], none: [] };
    const { elements } = defaultGateViewOf(declaredOf(output), fillOf(output));
    assert.deepEqual(elements.root?.children, ['hands-on']);
    assert.deepEqual(elements['hands-on']?.children, ['lead', 'count:openRisks']);
    assert.deepEqual(elements.lead?.props, { text: { $state: '/output/why' } });
    assert.deepEqual(elements['count:openRisks']?.props, {
      items: { $state: '/output/openRisks' },
      one: 'open risks',
      many: 'open risks',
    });
  });
  test('it is an empty stack where there is nothing, so a gate still has a view', () =>
    assert.deepEqual(defaultGateViewOf([], fillOf({})).elements, { root: { type: 'Stack', props: {}, children: [] } }));
});
