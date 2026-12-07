/**
 * The columns a small graph's nodes stand in (`markLayout`, `lib/graphMark.ts`): the layering of `lib/layout.ts` over the `after`
 * and `route` edges, left first, or why there is none. Pure.
 */
import type { MarkEdge } from '../../contracts/graph-mark.contract.ts';
import { cycleSaid, layering, stepsOf } from './layout.ts';

/**
 * The graph's columns, left first: each node of `names` in one column, right of every node it waits on. A graph with no edges has none
 * (null), and a graph whose edges go round has none and says why.
 * @param names The graph's nodes by name, in its order.
 * @param edges The graph's edges, or null for a graph listed without them.
 */
export function columnsOf(names: readonly string[], edges: readonly MarkEdge[] | null) {
  if (edges === null) return { columns: null, cycle: null };
  const { columns, stuck } = layering(stepsOf(names, edges));
  return stuck.length > 0 ? { columns: null, cycle: cycleSaid(stuck) } : { columns, cycle: null };
}
