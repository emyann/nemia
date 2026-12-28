/**
 * Why a view is refused (`viewRefusals`, `src/view/refusals.ts`). The verifier proves each node's refusals and the root's; what the
 * nodes together give is `viewRefusalsTestedSpec`'s, held here on every small view, and the PARTS the proofs read are held equal to the
 * catalog's (`VIEW_PARTS`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { VIEW_PARTS } from 'objects';
import { viewRefusalsTestedSpec, type DeclaredField, type WrittenNode, type WrittenView } from '../contracts/view-refusals.contract.ts';
import { viewRefusals } from '../src/view/refusals.ts';
import { catalogRead } from '../src/view/index.ts';

const laws = Object.entries(viewRefusalsTestedSpec.ensures).map(
  ([name, law]) => [name, holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean] as const,
);

const node = (key: string, type: string, extra: Partial<WrittenNode> = {}) =>
  ({
    key,
    type,
    children: [],
    acts: false,
    bound: [],
    listed: [],
    ...extra,
  }) satisfies WrittenNode;

const FIELDS: DeclaredField[][] = [
  [],
  [{ name: 'a', list: false, answered: false }],
  [{ name: 'a', list: true, answered: true }],
  [
    { name: 'a', list: true, answered: false },
    { name: 'changes', list: true, answered: true },
  ],
];

/** Every root a view may have, and every node a view may hold beside it. */
const ROOTS = [
  node('root', 'Stack', { children: ['field:a'] }),
  node('root', 'Group', { children: ['x', 'field:nope'] }),
  node('root', 'Prose'),
  node('root', 'Stack', { children: ['x', 'ghost'], acts: true }),
  node('field:a', 'Stack'),
];
const OTHERS: (WrittenNode | null)[] = [
  null,
  node('x', 'Prose'),
  node('x', 'Chart'),
  node('x', 'Changes'),
  node('x', 'Prose', { children: ['field:a'] }),
  node('x', 'Prose', { bound: ['/output/a/0', '/output/zzz'] }),
  node('field:zzz', 'Prose'),
  node('field:a', 'Tag', { acts: true }),
  node('field:a', 'Count', { bound: ['/output/a'], listed: ['/output/a'] }),
  node('x', 'First', { bound: ['/output/a'], listed: ['/output/a'] }),
  node('x', 'Count', { bound: ['/output/changes'], listed: ['/output/changes'] }),
  node('x', 'Group', { children: ['field:changes'] }),
  node('x', 'Files'),
  node('field:a', 'Files'),
  node('x', 'ChangedFiles'),
  node('field:a', 'ChangedFiles'),
  node('field:changes', 'Json'),
];

const VIEWS: WrittenView[] = (['closeout', 'gate'] as const).flatMap((use) => [
  ...ROOTS.flatMap((root) =>
    OTHERS.map((other) => ({ use, root: root.key === 'field:a' ? 'field:a' : 'root', nodes: other === null ? [root] : [root, other] })),
  ),
  { use, root: 'missing', nodes: [node('root', 'Stack')] },
]);

test('the nodes together give each law, for every small view and field list', () => {
  for (const view of VIEWS)
    for (const fields of FIELDS) {
      const output = viewRefusals(view, fields);
      const broken = laws.filter(([, law]) => !law({ input: [view, fields], output })).map(([name]) => name);
      assert.deepEqual(broken, [], JSON.stringify([view, fields]));
    }
});

test('a view that breaks several rules is refused for each, naming its node', () => {
  const refusals = viewRefusals(
    { use: 'closeout', root: 'root', nodes: [node('root', 'Stack', { children: ['x', 'gone'] }), node('x', 'Chart', { acts: true })] },
    [{ name: 'a', list: false, answered: false }],
  );
  assert.deepEqual(
    refusals.map((r) => [r.key, r.reason]),
    [
      ['root', 'ChildUnknown'],
      ['x', 'PartUnknown'],
      ['x', 'Acts'],
    ],
  );
});

test("the parts the proofs read are the catalog's: a part added to the catalog is added to the refusals", () => {
  assert.deepEqual(
    catalogRead().map((p) => p.part),
    [...VIEW_PARTS],
  );
  for (const part of VIEW_PARTS)
    assert.deepEqual(
      viewRefusals({ use: 'closeout', root: 'r', nodes: [node('r', 'Stack', { children: ['x'] }), node('x', part)] }, []).filter(
        (r) => r.reason === 'PartUnknown',
      ),
      [],
      part,
    );
});
