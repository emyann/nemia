/**
 * Why a view is refused (`viewRefusals`, `src/view/refusals.ts`). The verifier proves each node's refusals and the root's; what the
 * nodes together give is `viewRefusalsTestedSpec`'s, held here on every small view, and the PARTS the proofs read are held equal to the
 * catalog's (`VIEW_PARTS`). The fix a refusal ends with is no law of it: a step's and an agent's are told apart here, where each is loaded.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { holds } from '@emyann/tsverify';
import { VIEW_PARTS } from 'objects';
import { viewRefusalsTestedSpec, type DeclaredField, type WrittenNode, type WrittenView } from '../contracts/view-refusals.contract.ts';
import { parseAgent } from '../src/agents/agents.ts';
import { viewsJudged } from '../src/agents/beside/beside.ts';
import type { WorkflowError } from '../src/step/step.ts';
import { viewRefusals } from '../src/view/refusals.ts';
import { parseWorkflow } from '../src/workflow.ts';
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

/** The path that binds the field `field`, or a value `under` it. */
const at = (field: string, under = '') => ({ path: `/output/${field}${under}`, field });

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
  node('x', 'Prose', { bound: [at('a', '/0'), at('zzz'), { path: '/zzz', field: null }] }),
  node('field:zzz', 'Prose'),
  node('field:a', 'Tag', { acts: true }),
  node('field:a', 'Count', { bound: [at('a')], listed: ['a'] }),
  node('x', 'First', { bound: [at('a')], listed: ['a'] }),
  node('x', 'Count', { bound: [at('changes')], listed: ['changes'] }),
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
      for (const owner of ['step', 'agent'] as const) {
        const output = viewRefusals(view, fields, owner);
        const broken = laws.filter(([, law]) => !law({ input: [view, fields], output })).map(([name]) => name);
        assert.deepEqual(broken, [], JSON.stringify([view, fields, owner]));
      }
    }
});

test('a view that breaks several rules is refused for each, naming its node', () => {
  const refusals = viewRefusals(
    { use: 'closeout', root: 'root', nodes: [node('root', 'Stack', { children: ['x', 'gone'] }), node('x', 'Chart', { acts: true })] },
    [{ name: 'a', list: false, answered: false }],
    'step',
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

describe('the fix of a name not declared is said for the owner of the view, and no other refusal turns on it', () => {
  const nodes = [
    node('root', 'Stack', { children: ['x', 'field:gone'] }),
    node('x', 'Chart', { acts: true, bound: [at('gone')] }),
    node('field:gone', 'Prose'),
    node('y', 'Prose', { children: ['field:notez'] }),
  ];
  const refusals = (owner: 'step' | 'agent') => viewRefusals({ use: 'closeout', root: 'root', nodes }, [], owner);
  test('a child, a field and a path alone', () => {
    const ofAgent = refusals('agent');
    const differ = refusals('step').filter((refusal, i) => !isDeepStrictEqual(refusal, ofAgent[i]));
    assert.deepEqual(
      differ.map((refusal) => [refusal.key, refusal.reason]),
      [
        ['x', 'StateUnknown'],
        ['field:gone', 'FieldUnknown'],
        ['y', 'ChildUnknown'],
      ],
    );
  });

  const SCHEMA = '{"type":"object","properties":{"notes":{"type":"string"}},"required":["notes"],"additionalProperties":false}';
  const VIEW = '{"root":"root","elements":{"root":{"type":"Stack","props":{},"children":["field:notez"]}}}';
  const read = (file: string) => ({ 'x.schema.json': SCHEMA, 'x.view.json': VIEW })[file];
  const KEYS = 'output: x.schema.json\nview: x.view.json\n';
  const agent = parseAgent('scribe', `---\nrole: R\ndescription: D\n${KEYS}---\nBe it.\n`, read);
  const causesOf = (load: () => unknown) => {
    try {
      load();
    } catch (refused) {
      return (refused as WorkflowError).details?.causes;
    }
    return undefined;
  };
  const refusedFor = (where: string, owner: 'step' | 'agent') =>
    viewRefusals(
      { use: 'closeout', root: 'root', nodes: [node('root', 'Stack', { children: ['field:notez'] })] },
      [{ name: 'notes', list: false, answered: false }],
      owner,
    ).map((refusal) => ({ reason: 'FieldValueInvalid', field: 'view', message: `${where}: \`view: x.view.json\`: ${refusal.message}` }));
  const ROWS: Record<string, { load: () => unknown; causes: unknown[] }> = {
    "a step's own view": {
      load: () => parseWorkflow('a', `---\nkind: step\nplace: git\n${KEYS}---\nDo it.\n`, read),
      causes: refusedFor('a', 'step'),
    },
    "a step with an agent, its agent's view judged with the step's fields": {
      load: () => parseWorkflow('a', '---\nkind: step\nplace: git\nagent: scribe\n---\nDo it.\n', read, new Map([['scribe', agent]])),
      causes: refusedFor('a', 'step'),
    },
    "an agent's view judged alone": { load: () => viewsJudged(agent), causes: refusedFor('agents/scribe.md', 'agent') },
  };
  for (const [row, { load, causes }] of Object.entries(ROWS)) test(row, () => assert.deepEqual(causesOf(load), causes));
});

test("the parts the proofs read are the catalog's: a part added to the catalog is added to the refusals", () => {
  assert.deepEqual(
    catalogRead().map((p) => p.part),
    [...VIEW_PARTS],
  );
  for (const part of VIEW_PARTS)
    assert.deepEqual(
      viewRefusals({ use: 'closeout', root: 'r', nodes: [node('r', 'Stack', { children: ['x'] }), node('x', part)] }, [], 'step').filter(
        (r) => r.reason === 'PartUnknown',
      ),
      [],
      part,
    );
});
