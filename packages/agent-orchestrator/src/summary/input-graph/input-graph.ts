/**
 * A run's steps as a graph, its `consumes` edges included (`inputGraphOf`): read by `summary/graph.ts` and by
 * `contracts/workflow-graph.contract.ts`, which proves the graph `graph.ts` builds on it.
 */
import { DEFAULT_ROUNDS, thingOf } from '../../step/step.ts';
import type { EdgeKind, GraphNode } from 'objects';
import type { GraphStep, NodeOf } from '../../../contracts/workflow-graph.contract.ts';

/**
 * One edge of a run's graph, as the list and the run page draw it. `after`: `to` waits on `from`. `loop`: `from` is the looping step, and
 * `to` the step a round runs again — the one edge that points backwards — with `rounds`, how many rounds the loop may run, the first
 * included, and `thing`, the handoff a round gives `to` (the looping step's `produces:`), where it makes one. `route`: `from` is a
 * condition and `to` a node that `route` starts, one edge per route it names, in place of the `after` edge between them.
 */
export type GraphEdge =
  | { from: string; to: string; kind: Extract<EdgeKind, 'after'> }
  | { from: string; to: string; kind: Extract<EdgeKind, 'loop'>; rounds: number; thing?: string }
  | { from: string; to: string; kind: Extract<EdgeKind, 'route'>; route: string };

export type { GraphNode } from 'objects';

/**
 * `consumes`: `to` is handed `from`'s declared output, the handoff `thing` (its `consumes:`). Drawn on the run object's graph
 * alone until the board draws it.
 * @public
 */
export type ConsumesEdge = { from: string; to: string; kind: Extract<EdgeKind, 'consumes'>; thing: string };

/**
 * A run's steps as a graph: where the run's card leads, every edge between its steps, and each step as a node with its kind.
 */
export type RunGraph = { roots: string[]; edges: GraphEdge[]; nodes: GraphNode[] };

/** The run object's graph (`RunGraph`), its `consumes` edges beside `after`, `loop` and `route`. */
export type ObjectGraph = { roots: string[]; edges: Array<GraphEdge | ConsumesEdge>; nodes: GraphNode[] };

export type { GraphStep };

/**
 * A step as a node of the graph: its name and kind, its ends where it has any, the workflow it starts a run of where it has one,
 * what a card node does (`card`), and the
 * list it acts on one item at a time (`forEach`). Pure; its laws are `contracts/workflow-graph.contract.ts`'s.
 * @param step The step.
 */
export const nodeOf: NodeOf = (step) => ({
  name: step.name,
  kind: step.kind,
  ...(endingRoutes(step).length > 0 ? { ends: endingRoutes(step) } : {}),
  ...(step.workflow !== undefined ? { workflow: step.workflow } : {}),
  ...(step.card !== undefined ? { card: step.card } : {}),
  ...(step.forEach !== undefined ? { forEach: step.forEach } : {}),
});

/** The routes of a condition on which the run ends: those that start no node, in the order its file writes them. */
const endingRoutes = (step: GraphStep) => Object.keys(step.routes ?? {}).filter((route) => (step.routes?.[route] ?? []).length === 0);

/** The edges from `from` to `step`: a route edge per route of the condition `from` that starts `step`, else one `after` edge. */
const edgesFrom = (from: string, step: GraphStep, conditions: ReadonlyMap<string, GraphStep>) => {
  const started = Object.entries(conditions.get(from)?.routes ?? {}).filter(([, nodes]) => nodes.includes(step.name));
  return (
    started.length > 0
      ? started.map(([route]) => ({ from, to: step.name, kind: 'route', route }))
      : [{ from, to: step.name, kind: 'after' }]
  ) satisfies GraphEdge[];
};

/** What a step consumes: its `consumes:`, then the handoff its `forEach:` and its table's `from:` name, each once. */
const consumedBy = (step: GraphStep) =>
  new Set([
    ...(step.consumes ?? []),
    ...(step.forEach === undefined ? [] : [thingOf(step.forEach)]),
    ...(step.route?.kind === 'table' && step.route.from !== undefined ? [thingOf(step.route.from)] : []),
  ]);

/** The loop edge of a looping step back to `to`, its rounds and the handoff it produces for the next round. */
const loopEdge = (step: GraphStep, to: string) =>
  ({
    from: step.name,
    to,
    kind: 'loop',
    rounds: step.rounds ?? DEFAULT_ROUNDS,
    ...(step.produces !== undefined ? { thing: step.produces } : {}),
  }) satisfies GraphEdge;

/**
 * The graph of a run's steps, once, for every client to draw: so none derives it from `after` on its own, and a step the
 * api could not read a spec for is not taken for a root.
 *
 * `roots` are the steps with no `after`, in the workflow's order. An `after` edge per step a step waits on (a `route` edge per route
 * of the condition it waits on that starts it), a `consumes` edge per handoff it is handed, a `loop` edge from each looping
 * step back to its target, in that order per step; and `nodes`, every step with its kind (`nodeOf`). Only
 * between the steps given: an `after`, `consumes:` or `loop:` naming anything else, or the step itself, draws nothing and makes no
 * root of the step — which on a workflow `validate` accepts never happens, and on a record edited by hand keeps every step
 * reachable from the card. A loop that does not say how many rounds runs the default (`DEFAULT_ROUNDS`), as `capOf` in
 * status/status.ts reads it. Pure.
 * @param steps The run's steps, in the workflow's order.
 */
export function inputGraphOf(steps: readonly GraphStep[]) {
  const names = new Set(steps.map((s) => s.name));
  const conditions = new Map(steps.filter((s) => s.routes !== undefined).map((s) => [s.name, s]));
  const edges: ObjectGraph['edges'] = [];
  const roots: string[] = [];
  for (const step of steps) {
    const after = [...new Set(step.after)].filter((from) => names.has(from) && from !== step.name);
    if (!after.length) roots.push(step.name);
    for (const from of after) edges.push(...edgesFrom(from, step, conditions));
    for (const thing of consumedBy(step)) {
      const from = steps.find((s) => s.produces === thing)?.name;
      if (from !== undefined && from !== step.name) edges.push({ from, to: step.name, kind: 'consumes', thing });
    }
    if (step.loop && names.has(step.loop) && step.loop !== step.name) {
      edges.push(loopEdge(step, step.loop));
    }
  }
  return { roots, edges, nodes: steps.map(nodeOf) } satisfies ObjectGraph;
}
