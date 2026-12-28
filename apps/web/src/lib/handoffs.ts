/**
 * Which handoffs a run's graph draws for the node a person picked (`handoffsOf`), and how many lanes they take under a row
 * (`lanesOf`). The rule's laws are proved by `contracts/hand-offs.contract.ts`. Pure.
 */
import type { HandoffArc, HandoffEdge, HandoffsOf, NodeMark } from '../../contracts/hand-offs.contract.ts';

/** The mark of a node the run lists none of: hollow, not started. */
const markOf = (marks: readonly NodeMark[], name: string) => marks.find((one) => one.name === name)?.mark ?? 'todo';

/** The run has reached the node: it is done, at work, its check waiting on a condition, waiting on a person, failed or stopped. */
const started = (mark: string) =>
  mark === 'done' || mark === 'alive' || mark === 'half' || mark === 'yours' || mark === 'failure' || mark === 'rest';

/** Two edges that carry one thing from one node to the same other. */
const same = (a: HandoffEdge, b: HandoffEdge) => a.from === b.from && a.to === b.to && a.thing === b.thing;

/** Whether the thing was handed on along the edge. */
const handed = (marks: readonly NodeMark[], edge: HandoffEdge) =>
  edge.kind === 'loop' ? edge.goneRound : markOf(marks, edge.from) === 'done' && started(markOf(marks, edge.to));

/**
 * The handoffs a picked node draws: each edge that carries a thing into or out of it, once per maker, taker and thing, unless one end
 * was skipped; the declared edge governs where the loop carries the same thing.
 * @param picked The node a person picked.
 * @param edges The graph's edges that carry a thing.
 * @param marks Each node's mark.
 */
export const handoffsOf: HandoffsOf = (picked, edges, marks) =>
  edges
    .filter(
      (edge, i) =>
        (edge.from === picked || edge.to === picked) &&
        markOf(marks, edge.from) !== 'off' &&
        markOf(marks, edge.to) !== 'off' &&
        edges.findIndex((other) => same(other, edge) && other.kind === edge.kind) === i &&
        (edge.kind === 'consumes' || !edges.some((other) => same(other, edge) && other.kind === 'consumes')),
    )
    .map((edge) => ({
      from: edge.from,
      to: edge.to,
      thing: edge.thing,
      line: !handed(marks, edge) ? ('ahead' as const) : edge.kind === 'loop' ? ('loop' as const) : ('declared' as const),
    }));

/**
 * How many lanes a set of arcs takes under the picked node's row: as a maker one for each thing it makes, as a taker one for each
 * maker and thing.
 * @param arcs The arcs of one picked node.
 * @param picked The node a person picked.
 */
export const lanesOf = (arcs: readonly HandoffArc[], picked: string) => {
  const keys = arcs.map((arc) => (arc.from === picked ? `make:${arc.thing}` : `take:${arc.from}:${arc.thing}`));
  return new Set(keys).size;
};
