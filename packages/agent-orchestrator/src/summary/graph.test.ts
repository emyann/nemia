import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { DEFAULT_ROUNDS, parseWorkflow, validate } from '../workflow.ts';
import { flowOrdered } from '../workflow/index.ts';
import path from 'node:path';
import { loadWorkflows } from '../workflows/workflows.store.ts';
import { graphOf, inputGraphOf, routedDiagram, runGraph, runInputGraph, TRIAGE } from './graph.ts';

/**
 * Steps as `nemia start` freezes them, each file given `place: git`: parsed and validated, so the graph is read off what the run is judged
 * by.
 */
const workflow = (files: Record<string, string>, schemas: Record<string, string> = {}) => {
  const placed = (text: string) =>
    `---\nkind: step\nplace: git\n${text.startsWith('---\nkind: step\n') ? text.slice('---\nkind: step\n'.length) : `---\n${text}`}`;
  const steps = Object.entries(files).map(([name, text]) => parseWorkflow(name, placed(text), (file) => schemas[file]));
  validate(steps);
  return flowOrdered(steps);
};

const again = JSON.stringify({
  type: 'object',
  properties: { again: { type: 'boolean' } },
  required: ['again'],
  additionalProperties: false,
});

test('a two-step loop: the card leads to the target only, an `after` edge forward and a `loop` edge back', () => {
  const steps = workflow(
    {
      implement: 'Implement it.\n',
      review: '---\nkind: step\nafter: implement\nloop: implement\noutput: review.json\n---\nReview it.\n',
    },
    { 'review.json': again },
  );
  assert.deepEqual(
    graphOf(steps),
    {
      roots: ['implement'],
      edges: [
        { from: 'implement', to: 'review', kind: 'after' },
        { from: 'review', to: 'implement', kind: 'loop', rounds: DEFAULT_ROUNDS },
      ],
      nodes: [
        { name: 'implement', kind: 'step' },
        { name: 'review', kind: 'step' },
      ],
    },
    'the loop edge runs from the looping step back to its target, with the rounds the parser set for a loop that does not say',
  );

  const capped = workflow(
    {
      implement: 'Implement it.\n',
      review: '---\nkind: step\nafter: implement\nloop: implement\nrounds: 5\noutput: review.json\n---\nReview it.\n',
    },
    { 'review.json': again },
  );
  assert.deepEqual(graphOf(capped).edges.at(-1), { from: 'review', to: 'implement', kind: 'loop', rounds: 5 });
});

test('a chain with a fan-out: one root, an edge per `after`, and a fan-in reached from each of its parents', () => {
  const steps = workflow({
    plan: 'Plan it.\n',
    api: '---\nkind: step\nafter: plan\n---\nBuild the api.\n',
    web: '---\nkind: step\nafter: plan\n---\nBuild the web app.\n',
    ship: '---\nkind: step\nafter: api, web\n---\nShip it.\n',
  });
  assert.deepEqual(graphOf(steps), {
    roots: ['plan'],
    nodes: [
      { name: 'plan', kind: 'step' },
      { name: 'api', kind: 'step' },
      { name: 'web', kind: 'step' },
      { name: 'ship', kind: 'step' },
    ],
    edges: [
      { from: 'plan', to: 'api', kind: 'after' },
      { from: 'plan', to: 'web', kind: 'after' },
      { from: 'api', to: 'ship', kind: 'after' },
      { from: 'web', to: 'ship', kind: 'after' },
    ],
  });
});

test('a workflow with no loop has no `loop` edge, and every step that waits on none is a root', () => {
  const steps = workflow({
    implement: 'Implement it.\n',
    /** `resume:` implies `after:`: a step that continues another waits on it. */
    respond: '---\nkind: step\nafter: review\nresume: implement\n---\nAnswer the review.\n',
    review: '---\nkind: step\nafter: implement\n---\nReview it.\n',
    tokens: 'Pick the colour tokens.\n',
  });
  const graph = graphOf(steps);
  assert.deepEqual(graph.roots, ['implement', 'tokens']);
  assert.deepEqual(
    graph.edges.map((e) => `${e.from} ${e.kind} ${e.to}`),
    ['review after respond', 'implement after respond', 'implement after review'],
  );
  assert.equal(
    graph.edges.some((e) => e.kind === 'loop'),
    false,
  );
});

test('an edge naming a step not in the graph is not drawn, and does not make its step unreachable', () => {
  assert.deepEqual(
    graphOf([
      { name: 'review', kind: 'step' as const, after: ['gone', 'gone'], loop: 'gone', rounds: 2 },
      { name: 'self', kind: 'step' as const, after: ['self'] },
    ]),
    {
      roots: ['review', 'self'],
      edges: [],
      nodes: [
        { name: 'review', kind: 'step' },
        { name: 'self', kind: 'step' },
      ],
    },
    'a record edited by hand, the one place such an edge is: `validate` refuses a workflow that names a step it does not have',
  );
  assert.deepEqual(graphOf([]), { roots: [], edges: [], nodes: [] });
});

test("a run's graph: the judged steps' edges, and a root for each step the run shows that they do not have, in the run's order", () => {
  const steps = workflow({ implement: 'Implement it.\n', review: '---\nkind: step\nafter: implement\n---\nReview it.\n' });
  assert.deepEqual(runGraph(steps, ['implement', 'review', 'docs']), {
    roots: ['implement', 'docs'],
    nodes: [
      { name: 'implement', kind: 'step' },
      { name: 'review', kind: 'step' },
      { name: 'docs', kind: 'step' },
    ],
    edges: [{ from: 'implement', to: 'review', kind: 'after' }],
  });
  assert.deepEqual(
    runGraph(steps, ['review', 'implement']),
    graphOf(steps),
    "a name the steps have adds nothing: the run's order of them is not the graph's",
  );
});

test('a looping step that produces a handoff draws it on its loop edge as the `thing` a round gives the step it runs again', () => {
  assert.deepEqual(
    inputGraphOf([
      { name: 'implement', kind: 'step' as const, after: [] },
      { name: 'review', kind: 'step' as const, after: ['implement'], produces: 'findings', loop: 'implement', rounds: 3 },
    ]).edges.at(-1),
    { from: 'review', to: 'implement', kind: 'loop', rounds: 3, thing: 'findings' },
  );
});

describe('a `consumes` edge per handoff a step consumes, drawn after its `after` edges and before its `loop` edge', () => {
  test('a step consuming what a step it waits on produces draws one `consumes` edge beside its `after` edge', () => {
    assert.deepEqual(
      inputGraphOf([
        { name: 'design', kind: 'step' as const, after: [], produces: 'spec' },
        { name: 'implement', kind: 'step' as const, after: ['design'], consumes: ['spec', 'spec'], loop: 'design', rounds: 2 },
      ]).edges,
      [
        { from: 'design', to: 'implement', kind: 'after' },
        { from: 'design', to: 'implement', kind: 'consumes', thing: 'spec' },
        { from: 'implement', to: 'design', kind: 'loop', rounds: 2 },
      ],
    );
  });
  test("a step that consumes through its forEach: or a table's from: draws a `consumes` edge too, once beside a consumes: of the same", () => {
    assert.deepEqual(
      inputGraphOf([
        { name: 'design', kind: 'step' as const, after: [], produces: 'spec' },
        { name: 'cut', kind: 'workflow' as const, after: [], workflow: 'build', forEach: 'spec.parts', consumes: ['spec'] },
        { name: 'next', kind: 'condition' as const, after: [], route: { kind: 'table', from: 'spec.handsOver' }, routes: { go: ['cut'] } },
        { name: 'judged', kind: 'condition' as const, after: [], route: { kind: 'judge' }, routes: { go: ['cut'] } },
      ]).edges.filter((e) => e.kind === 'consumes'),
      [
        { from: 'design', to: 'cut', kind: 'consumes', thing: 'spec' },
        { from: 'design', to: 'next', kind: 'consumes', thing: 'spec' },
      ],
    );
  });
  test('a thing no step produces, or the step itself produces, draws nothing', () => {
    assert.deepEqual(
      inputGraphOf([{ name: 'review', kind: 'step' as const, after: [], produces: 'verdict', consumes: ['gone', 'verdict'] }]),
      {
        roots: ['review'],
        nodes: [{ name: 'review', kind: 'step' }],
        edges: [],
      },
    );
  });
  test('the page and the list draw no `consumes` edge', () => {
    assert.deepEqual(
      graphOf([
        { name: 'design', kind: 'step' as const, after: [], produces: 'spec' },
        { name: 'implement', kind: 'step' as const, after: [], consumes: ['spec'] },
      ]).edges,
      [],
    );
  });
  test('a workflow read from its files draws the edge its `consumes:` says', () => {
    const steps = workflow(
      {
        design: '---\nkind: step\nproduces: plan\noutput: plan.json\n---\nDesign it.\n',
        implement: '---\nkind: step\nconsumes: plan\n---\nImplement it.\n',
      },
      { 'plan.json': again },
    );
    assert.deepEqual(
      inputGraphOf(steps).edges.map((e) => `${e.from} ${e.kind} ${e.to}`),
      ['design after implement', 'design consumes implement'],
    );
  });
});

/** The tests' `triage` workflow, as `nemia start` would freeze it. */
const triage = () => loadWorkflows(path.join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'team', 'triage'));

test('a condition: a route edge per route that starts a node in place of the after edge, and every node with its kind', () => {
  assert.deepEqual(graphOf(triage()), {
    roots: ['plan'],
    edges: [
      { from: 'plan', to: 'triage', kind: 'after', field: 'surface' },
      { from: 'triage', to: 'build-backend', kind: 'route', route: 'backend' },
      { from: 'triage', to: 'build-web', kind: 'route', route: 'web' },
      { from: 'triage', to: 'handoff', kind: 'route', route: 'web' },
      { from: 'build-web', to: 'notes', kind: 'after' },
      { from: 'build-backend', to: 'notes', kind: 'after' },
    ],
    nodes: [
      { name: 'plan', kind: 'step' },
      { name: 'triage', kind: 'condition', ends: ['docs'] },
      { name: 'build-backend', kind: 'step' },
      { name: 'build-web', kind: 'step' },
      { name: 'handoff', kind: 'workflow', workflow: 'dev' },
      { name: 'notes', kind: 'step' },
    ],
  });
});

describe('a lane says the field its node reads, and on a run how many items the list holds', () => {
  /** A step that hands on a word, a list of cards and a list of parts, the parts through the condition its word routes. */
  const cutting = [
    { name: 'outline', kind: 'step' as const, after: [], produces: 'spec' },
    { name: 'shelve', kind: 'card' as const, after: ['outline'], forEach: 'spec.cards' },
    {
      name: 'sort',
      kind: 'condition' as const,
      after: ['outline'],
      route: { kind: 'table', from: 'spec.size' },
      routes: { cut: ['split'], whole: ['draft'] },
    },
    { name: 'split', kind: 'workflow' as const, after: ['sort'], workflow: 'chapter', forEach: 'spec.parts' },
    { name: 'draft', kind: 'step' as const, after: ['sort'], consumes: ['spec'] },
  ];
  const lanes = (graph: { edges: ReturnType<typeof inputGraphOf>['edges'] }) =>
    graph.edges.flatMap((e) => (e.kind === 'after' || e.kind === 'route' ? [[`${e.from} ${e.to}`, e.field, e.count]] : []));
  test('a workflow says each field on the lane that brings it, through a condition too, and no count', () => {
    assert.deepEqual(lanes(graphOf(cutting)), [
      ['outline shelve', 'cards', undefined],
      ['outline sort', 'size', undefined],
      ['sort split', 'parts', undefined],
      ['sort draft', undefined, undefined],
    ]);
  });
  test('a run says the count of each list, none included, and asks for no other field', () => {
    const held: Record<string, number> = { 'outline.cards': 0, 'outline.parts': 5 };
    const asked: string[] = [];
    const graph = runInputGraph(cutting, [], (maker, field) => {
      asked.push(`${maker}.${field}`);
      return held[`${maker}.${field}`];
    });
    assert.deepEqual(lanes(graph), [
      ['outline shelve', 'cards', 0],
      ['outline sort', 'size', undefined],
      ['sort split', 'parts', 5],
      ['sort draft', undefined, undefined],
    ]);
    assert.deepEqual(asked, ['outline.cards', 'outline.parts']);
  });
});

test('a node two routes start draws two route edges; a node after a condition that no route starts keeps its after edge', () => {
  const graph = graphOf([
    { name: 'pick', kind: 'condition' as const, after: [], routes: { a: ['both'], b: ['both'] } },
    { name: 'both', kind: 'step' as const, after: ['pick'] },
    { name: 'every', kind: 'step' as const, after: ['pick'] },
  ]);
  assert.deepEqual(graph.edges, [
    { from: 'pick', to: 'both', kind: 'route', route: 'a' },
    { from: 'pick', to: 'both', kind: 'route', route: 'b' },
    { from: 'pick', to: 'every', kind: 'after' },
  ]);
});

test('a run of an all-step workflow serves every node as a step', () => {
  const plain = [
    { name: 'a', kind: 'step' as const, after: [] },
    { name: 'b', kind: 'step' as const, after: ['a'] },
  ];
  const nodes = [
    { name: 'a', kind: 'step' },
    { name: 'b', kind: 'step' },
  ];
  assert.deepEqual(graphOf(plain).nodes, nodes);
  assert.deepEqual(inputGraphOf(plain).nodes, nodes);
  assert.deepEqual(runInputGraph(plain, ['a', 'b']).nodes, nodes);
});

test('a card node is served as a card, a forEach workflow node carries its list', () => {
  const graph = graphOf([
    { name: 'door', kind: 'condition' as const, after: [], routes: { backlog: ['backlog'], cut: ['cut'] } },
    { name: 'backlog', kind: 'card' as const, after: ['door'] },
    { name: 'cut', kind: 'workflow' as const, after: ['door'], workflow: 'build', forEach: 'design.parts' },
  ]);
  assert.deepEqual(graph.nodes, [
    { name: 'door', kind: 'condition' },
    { name: 'backlog', kind: 'card' },
    { name: 'cut', kind: 'workflow', workflow: 'build', forEach: 'design.parts' },
  ]);
  const lines = routedDiagram(graph).split('\n');
  assert.ok(lines.includes('  state "backlog (card)" as backlog'));
  assert.ok(lines.includes('  backlog --> [*]: sent'));
});

test("the drawing's workflow is the folder's: `TRIAGE` reads as the tests' triage, and the diagram prints from it", () => {
  assert.deepEqual(graphOf(TRIAGE), graphOf(triage()));
  assert.equal(routedDiagram(), routedDiagram(graphOf(triage())));
  const lines = routedDiagram().split('\n');
  for (const line of ['  triage --> build_web: web', '  triage --> [*]: docs (ends)', '  handoff --> [*]: sent', '  notes --> [*]'])
    assert.ok(lines.includes(line), line);
});

test("a Workflow's graph: every step a node with its kind, a routed one's and a plain one's, its edges the run's", () => {
  const typed = inputGraphOf(TRIAGE);
  assert.deepEqual(
    typed.nodes.map((n) => [n.name, n.kind]),
    TRIAGE.map((s) => [s.name, s.name === 'triage' ? 'condition' : s.name === 'handoff' ? 'workflow' : 'step']),
  );
  assert.equal(typed.nodes.find((n) => n.name === 'handoff')?.workflow, 'dev', 'a workflow node names the workflow it files for');
});
