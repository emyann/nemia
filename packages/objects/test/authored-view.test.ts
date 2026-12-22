/**
 * An author's view filled for one closeout (`authoredViewOf`, `src/authored-view.ts`). The verifier proves the root is kept
 * (`contracts/authored-view.contract.ts`) and leaves the other laws `unknown`; `authoredNodesTestedSpec` states them and each holds here on
 * every small view and field list. The record the door takes and gives is the wiring no proof reaches.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { authoredNodesTestedSpec, type AuthoredNodes, type FieldNode } from '../contracts/authored-view.contract.ts';
import { authoredNodesOf, authoredViewOf } from '../src/authored-view.ts';

const laws = Object.entries(authoredNodesTestedSpec.ensures).map(
  ([name, law]) => [name, holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean] as const,
);

/** The node Nemia draws the field `name` by: each field its own, so one drawn by another's is seen. */
const proseOf = (name: string) => ({ type: 'Prose' as const, props: { text: `filled ${name}` }, children: [] });

/** Each way the three fields `a`, `b` and `c` may hold something or nothing. */
const FIELDS: FieldNode[][] = [0, 1, 2, 3, 4, 5, 6, 7].map((bits) =>
  ['a', 'b', 'c'].map((name, i) => ({ name, node: bits & (1 << i) ? proseOf(name) : null })),
);

/** The children a root may list: any of the fields' keys, in either order, and a group. */
const ROOT_CHILDREN = [
  [],
  ['field:a'],
  ['group'],
  ['field:b', 'group'],
  ['group', 'field:a', 'field:c'],
  ['field:c', 'field:b', 'field:a', 'group'],
];

/** The children the group may list. */
const GROUP_CHILDREN = [[], ['field:b'], ['field:a', 'field:c']];

/** What the author may write out of `field:a`: nothing, a tag, or a group that holds `field:b`. */
const WRITTEN_OUT = [
  [],
  [{ key: 'field:a', element: { type: 'Tag', props: { word: 'mine' }, children: [] } }],
  [{ key: 'field:a', element: { type: 'Group', props: { title: 'A' }, children: ['field:b'] } }],
];

/**
 * Each root's children, group's children and written-out `field:a` as one view: the group is reached by some roots and not by others, so a
 * field only an unreached group lists is among them.
 */
const VIEWS: AuthoredNodes[] = ROOT_CHILDREN.flatMap((root) =>
  GROUP_CHILDREN.flatMap((group) =>
    WRITTEN_OUT.map((writtenOut) => ({
      root: 'root',
      nodes: [
        { key: 'root', element: { type: 'Stack', props: {}, children: root } },
        { key: 'group', element: { type: 'Group', props: { title: 'G' }, children: group } },
        ...writtenOut,
      ],
    })),
  ),
);

test('every law holds of the filled view, for every small view and field list', () => {
  let ran = 0;
  for (const view of VIEWS)
    for (const fields of FIELDS) {
      const allowed = view.nodes.every((node) =>
        node.element.children.every((child) => view.nodes.some((n) => n.key === child) || fields.some((f) => `field:${f.name}` === child)),
      );
      if (!allowed) continue;
      const output = authoredNodesOf(view, fields);
      const broken = laws.filter(([, law]) => !law({ input: [view, fields], output })).map(([name]) => name);
      assert.deepEqual(broken, [], JSON.stringify([view, fields]));
      ran += 1;
    }
  assert.ok(ran > 100, 'the small views cover many cases');
});

test('the door takes the view as a record and gives a record: a field not placed closes the root, one holding nothing is dropped', () => {
  const filled = authoredViewOf(
    {
      root: 'root',
      elements: { root: { type: 'Stack', props: {}, children: ['field:b', 'field:gone'] } },
    },
    [
      { name: 'a', node: proseOf('a') },
      { name: 'b', node: proseOf('b') },
      { name: 'gone', node: null },
    ],
  );
  assert.deepEqual(filled.elements.root?.children, ['field:b', 'field:a']);
  assert.deepEqual(Object.keys(filled.elements).sort(), ['field:a', 'field:b', 'root']);
});
