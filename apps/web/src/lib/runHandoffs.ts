/**
 * The edges a run's graph carries a thing along, and each step's mark, as the graph and a step's panel both read them to say which
 * hand-offs a picked step has (`handoffsOf`, lib/handoffs.ts). Pure.
 */
import type { HandoffEdge, NodeMark } from '../../contracts/hand-offs.contract.ts';
import type { RunGraph } from './api/graph';
import type { RunView } from './api/judged';
import type { Frozen } from 'ui/facts/frozen';
import { edgesOf } from './canvas';
import { drawnEdges, flowSteps } from './graphMark';
import { railStates } from './runWords';
import { partsNeeding, type JoinRead } from './joinSays';
import { markInHand, stepMark, waitsNow } from './stepMark';

/** What `runHandoffsOf` reads of a run: its graph, steps and who holds it. */
type Run = {
  graph: Frozen<RunGraph>;
  steps: Parameters<typeof railStates>[0] & Parameters<typeof flowSteps>[0]['steps'] & ReadonlyArray<{ join?: JoinRead }>;
  cancelledAt: string | null;
  holding?: RunView['holding'];
  assignee?: RunView['assignee'];
};

/**
 * The edges of the run's graph that carry a thing — each `consumes` edge it serves, and each loop that hands one, gone round or not —
 * and each step's mark.
 * @param run The run.
 */
export function runHandoffsOf(run: Run) {
  const held = run.holding != null;
  const cancelled = run.cancelledAt !== null;
  const edges = drawnEdges(run.graph);
  const drawn = railStates(run.steps, cancelled, held);
  const canvas = new Map(edges ? edgesOf({ ...run.graph, edges }, flowSteps(run)).map((edge) => [edge.id, edge]) : []);
  const marks: NodeMark[] = drawn.map((step, i) => ({
    name: step.name,
    mark: markInHand(
      stepMark(step.state, waitsNow(drawn, i, held), false, partsNeeding(run.steps[i]?.join).length > 0),
      run.assignee != null,
    ),
  }));
  const consumes = (run.graph.handoffs ?? []).map((edge) => ({
    from: edge.from,
    to: edge.to,
    thing: edge.thing,
    kind: 'consumes' as const,
    goneRound: false,
  }));
  const loops = run.graph.edges.flatMap((edge) =>
    edge.kind === 'loop' && edge.thing !== undefined
      ? [
          {
            from: edge.from,
            to: edge.to,
            thing: edge.thing,
            kind: 'loop' as const,
            goneRound: canvas.get(`loop:${edge.from}->${edge.to}`)?.label != null,
          },
        ]
      : [],
  );
  const carried: HandoffEdge[] = [...consumes, ...loops];
  return { carried, marks };
}
