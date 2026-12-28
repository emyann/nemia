/**
 * What the canvases draw of a routed workflow: which node is no plain step (the graph's `nodes`), and on a run, the route
 * each condition took, read off what each step serves of its routing (`RunStepStatus.route`), never off its sentence. Its state is the
 * codes' (`status.ts`), and what a workflow node sent the step's own `sent`. Pure.
 */
import type { StepRoute } from 'objects';
import type { RunGraph } from './api/graph.ts';
import type { Frozen } from 'ui/facts/frozen';

/** A step as its routing is read: what it says of it, absent where it says nothing. */
type Routing = { readonly route?: StepRoute };

/**
 * The route a condition took by its table or by a person's hand, which its own row says; null for one its script or its judge answered,
 * whose row says how its session ended, for a route only proposed, and for a step that took none.
 * @param step The step, with what it serves of its routing.
 */
export function routeGiven(step: Routing) {
  const { route } = step;
  return route?.kind === 'took' && (route.by === 'table' || route.by === 'person') ? route.route : null;
}

/**
 * Each node of the graph that is no plain step, by name: none for a workflow of steps alone.
 * @param graph The run's graph.
 */
export function nodeKinds(graph: Frozen<RunGraph>) {
  return new Map(graph.nodes.filter((n) => n.kind !== 'step').map((n) => [n.name, n]));
}

/**
 * The route each condition of a run took, by its name, whoever answered it. None for a condition that has answered none, or that only
 * proposes one at its gate.
 * @param steps The run's steps, each with its name and what it serves of its routing.
 */
export function takenRoutes(steps: ReadonlyArray<{ readonly name: string } & Routing>) {
  return new Map(steps.flatMap(({ name, route }) => (route?.kind === 'took' ? [[name, route.route] as const] : [])));
}

/**
 * The routes a condition answers in its graph, in the graph's order: each its route edges name, then each it ends on.
 * @param graph The run's graph.
 * @param condition The condition's name.
 */
export function routesOf(graph: Frozen<RunGraph>, condition: string) {
  const routes = graph.edges.flatMap((e) => (e.kind === 'route' && e.from === condition ? [e.route] : []));
  const ends = nodeKinds(graph).get(condition)?.ends ?? [];
  return [...new Set([...routes, ...ends])];
}

/**
 * What each route of a condition starts, in the graph's order: a step once, with every route that starts it, then the run's end (`step`
 * null) with the routes that end it, where some do.
 * @param graph The run's graph.
 * @param condition The condition's name.
 */
export function routeStartsOf(graph: Frozen<RunGraph>, condition: string) {
  const edges = graph.edges.flatMap((e) => (e.kind === 'route' && e.from === condition ? [e] : []));
  const ends = nodeKinds(graph).get(condition)?.ends ?? [];
  const routesInto = (step: string) => [...new Set(edges.filter((e) => e.to === step).map((e) => e.route))];
  return [
    ...[...new Set(edges.map((e) => e.to))].map((step) => ({ step, routes: routesInto(step) })),
    ...(ends.length > 0 ? [{ step: null, routes: ends }] : []),
  ];
}

/**
 * The routes that lead to a node, in the graph's order, each word once: those of every condition whose route edge starts it, none for a
 * node no route starts.
 * @param graph The graph of a run or of a workflow.
 * @param node The node's name.
 */
export function routesTo(graph: Frozen<RunGraph>, node: string) {
  return [...new Set(graph.edges.flatMap((e) => (e.kind === 'route' && e.to === node ? [e.route] : [])))];
}
