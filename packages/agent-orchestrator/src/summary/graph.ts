import {
  inputGraphOf,
  type CountOf,
  type GraphEdge,
  type GraphNode,
  type GraphStep,
  type ObjectGraph,
  type RunGraph,
} from './input-graph/input-graph.ts';

export {
  inputGraphOf,
  type GraphEdge,
  type GraphNode,
  type GraphStep,
  type ObjectGraph,
  type RunGraph,
} from './input-graph/input-graph.ts';

/**
 * `inputGraphOf` without its `consumes` edges, each lane saying the field it hands on and no count: a workflow's graph. Pure.
 * @param steps The workflow's steps, in its order.
 */
export function graphOf(steps: readonly GraphStep[]) {
  const { edges, ...rest } = inputGraphOf(steps);
  return { ...rest, edges: edges.filter((e): e is GraphEdge => e.kind !== 'consumes') } satisfies RunGraph;
}

const withShown = (steps: readonly GraphStep[], names: readonly string[]) => [
  ...steps,
  ...names.filter((name) => !steps.some((s) => s.name === name)).map((name) => ({ name, kind: 'step' as const, after: [] })),
];

/**
 * The graph of the steps a run is judged by (`judgedSteps`) and shown with (`stepNames`): `graphOf` over the judged workflow, then a
 * step with no `after` for each name the run shows beside it, which is a root. One function for the run's page and the list, so a card
 * draws what its page draws.
 * @param steps The steps the run is judged by.
 * @param names The names of the steps the run shows, in their order.
 */
export function runGraph(steps: readonly GraphStep[], names: readonly string[]) {
  return graphOf(withShown(steps, names)) satisfies RunGraph;
}

/**
 * `runGraph` with the `consumes` edges, and on each lane of a list its count: the run object's graph. Pure.
 * @param steps The steps the run is judged by.
 * @param names The names of the steps the run shows, in their order.
 * @param countOf How many items a list a node signed off with holds; left out, no lane says a count.
 */
export function runInputGraph(steps: readonly GraphStep[], names: readonly string[], countOf?: CountOf) {
  return inputGraphOf(withShown(steps, names), countOf) satisfies ObjectGraph;
}

/**
 * The tests' `triage` workflow (`test/fixtures/team/triage`) as its graph reads it, in the order `loadWorkflows` gives its steps:
 * `graph.test.ts` holds it equal to the folder, so the drawing below cannot drift from the folder.
 */
export const TRIAGE: readonly GraphStep[] = [
  { name: 'plan', kind: 'step', after: [], produces: 'scope' },
  {
    name: 'triage',
    kind: 'condition',
    after: ['plan'],
    route: { kind: 'table', from: 'scope.surface' },
    routes: { web: ['build-web', 'handoff'], backend: ['build-backend'], docs: [] },
  },
  { name: 'build-backend', kind: 'step', after: ['triage'] },
  { name: 'build-web', kind: 'step', after: ['triage'] },
  { name: 'handoff', kind: 'workflow', after: ['triage'], workflow: 'dev' },
  { name: 'notes', kind: 'step', after: ['build-web', 'build-backend'] },
];

const stateId = (name: string) => name.replace(/[^\w]/g, '_');

const stateLabel = (node: GraphNode) =>
  node.kind === 'condition'
    ? `${node.name} (condition)`
    : node.kind === 'workflow'
      ? `${node.name} (workflow ${node.workflow ?? ''})`
      : node.kind === 'card'
        ? `${node.name} (card)`
        : node.kind === 'join'
          ? `${node.name} (join)`
          : node.name;

const edgeLine = (e: GraphEdge) => {
  const head = `  ${stateId(e.from)} --> ${stateId(e.to)}`;
  return e.kind === 'route' ? `${head}: ${e.route}` : e.kind === 'loop' ? `${head}: again (rounds ${e.rounds})` : head;
};

/**
 * How a node ends the run: a condition on each route that starts no node, a workflow or card node once its card is filed, unless
 * a join waits for the runs it starts, a leaf once it ran, and a join nothing follows once it passed.
 */
const endLines = (node: GraphNode, edges: readonly GraphEdge[]) => {
  const id = stateId(node.name);
  const ends = (node.ends ?? []).map((route) => `  ${id} --> [*]: ${route} (ends)`);
  const leaf = !edges.some((e) => e.from === node.name && e.kind !== 'loop');
  if (node.kind === 'workflow' || node.kind === 'card') return leaf ? [...ends, `  ${id} --> [*]: sent`] : ends;
  return leaf && (node.kind === 'step' || node.kind === 'join') ? [...ends, `  ${id} --> [*]`] : ends;
};

/**
 * A workflow drawn as a Mermaid state diagram: the card leads to each root, an edge per `after`, a labelled edge per route and loop, and
 * each way the run ends. Given no graph, the tests' `triage` workflow (`TRIAGE`), for `docs/model.md`'s `diagram:workflow`. Pure.
 * @param graph The workflow's graph; left out, the tests' `triage` workflow's.
 */
export const routedDiagram = (graph: RunGraph = graphOf(TRIAGE)) => {
  const { nodes } = graph;
  return [
    'stateDiagram-v2',
    ...graph.roots.map((root) => `  [*] --> ${stateId(root)}`),
    ...nodes.map((n) => `  state "${stateLabel(n)}" as ${stateId(n.name)}`),
    ...graph.edges.map(edgeLine),
    ...nodes.flatMap((n) => endLines(n, graph.edges)),
  ].join('\n');
};
