/**
 * What the canvases work out, without React Flow: which edges are complete and how each is drawn, the packets a handoff carries, and the
 * label of a loop and its path. Pure.
 */
import type { GraphEdge, RunGraph } from './api/graph.ts';
import type { Point } from './layout';
import { satisfiesAfter, type StepState } from './status.ts';
import type { Frozen } from 'ui/facts/frozen';

/**
 * A session is going, so its attempt's time is still counting.
 * @param state The step's state.
 */
export const isLive = (state: StepState) => state === 'working' || state === 'asks-in-session';

/**
 * What an edge says, which is how the canvases draw it (`edgeLine`): `done`, the work at both its ends is done — solid;
 * `running`, work is moving along it now — in the running colour, a dot travelling it; `to-come`, what it stands for is
 * still to happen — dashed, and still.
 */
type EdgeState = 'to-come' | 'running' | 'done';

/**
 * Work is moving into a step: its session is at work, or a command of its check runs. Not a wait on a condition, a step asking a person, a
 * human gate, a refused check or a step not filed: nothing is moving there.
 * @param state The step's state.
 */
export const movingInto = (state: StepState) => state === 'working' || state === 'checking';

/**
 * An edge into `target`: done once the work at both ends is, running while work moves into the target, and to come otherwise.
 * @param sourceDone Whether the work at the edge's source is done.
 * @param target The state of the step the edge goes into.
 */
export const edgeState = (sourceDone: boolean, target: StepState) =>
  sourceDone && satisfiesAfter(target) ? 'done' : movingInto(target) ? 'running' : 'to-come';

/**
 * An edge as the canvases draw it. `state`: what it says — on a `loop` edge never `done`, since it stands for a round that
 * may yet come: `running` while its next round is due, and `to-come` otherwise. `label`: on a `loop` edge past its first
 * round, the round it is on.
 */
type CanvasEdge = {
  id: string;
  source: string;
  target: string;
  kind: GraphEdge['kind'];
  state: EdgeState;
  label: string | null;
  /** A route edge its condition answered another route than: drawn thin and faint (`edgeLine`). False on every other edge. */
  untaken: boolean;
};

/**
 * What a step hands the step that consumes the handoff it produces: the giver and the taker, its label, the giver's name, which the
 * graph's edge, the giver's Gave and the taker's Got all say, and how many fields and files the giver's shown try gave.
 */
export type Packet = { from: string; to: string; label: string; fields: number | null; files: number | null };

/** A step as its packets read it: its name, the handoffs it consumes and the one it produces, and what its shown try gave. */
type PacketStep = { name: string; consumes: readonly string[]; produces: string | null; fields: number | null; files: number | null };

/**
 * A packet's label: the name of the step that gave it.
 * @param giver The name of the step that gave the packet.
 */
export const packetLabel = (giver: string) => giver;

/**
 * Every packet of a run: one for each handoff its taker consumes that a step of the run produces, in the takers' order, then the consumes'.
 * @param steps The run's steps, each with the steps it is handed and what its shown try gave.
 */
export function packetsOf(steps: readonly PacketStep[]) {
  return steps.flatMap((taker) =>
    taker.consumes.flatMap((thing) => {
      const giver = steps.find((s) => s.produces === thing);
      return giver ? [{ from: giver.name, to: taker.name, label: packetLabel(giver.name), fields: giver.fields, files: giver.files }] : [];
    }),
  );
}

/**
 * The steps that hand the step `step` what it consumes: those whose declared output (`produces`) it takes, which its Got and the
 * packets into it count from.
 * @param run The run, its steps each with the handoffs it consumes and the one it produces.
 * @param step The taker's name.
 */
export function giversOf(
  run: {
    readonly steps: ReadonlyArray<{
      readonly name: string;
      readonly spec?: { readonly consumes?: readonly string[]; readonly produces?: string | null } | null;
    }>;
  },
  step: string,
) {
  const consumes = run.steps.find((s) => s.name === step)?.spec?.consumes ?? [];
  return run.steps.filter((s) => s.name !== step && s.spec?.produces != null && consumes.includes(s.spec.produces)).map((s) => s.name);
}

/** A step as its edges read it: its state, the note the list words beside it, and whether its next round is due, as the api answers it. */
export type EdgeStep = { name: string; state: StepState; note: string | null; roundDue: boolean };

/**
 * The run's graph as the api gives it, between the steps the run has: an `after` edge done when the work at both ends is
 * done — verified, or on its own word — and a `loop` edge from the looping step back to its target. A `route` edge is drawn as an `after`
 * one labelled with its route, and untaken where its condition took another route (`taken`, by condition) or its target was skipped; an
 * edge that leaves an omitted step is untaken too.
 * @param graph The run's graph as the api gives it.
 * @param steps The steps the run has, each with its state, its note and whether its next round is due.
 * @param taken The route each step's condition took, by the step's name; none by default.
 */
export function edgesOf(graph: Frozen<RunGraph>, steps: readonly EdgeStep[], taken: ReadonlyMap<string, string> = new Map()) {
  const of = new Map(steps.map((s) => [s.name, s]));
  const drawn = new Map<string, CanvasEdge>();
  for (const edge of graph.edges) {
    const source = of.get(edge.from);
    const target = of.get(edge.to);
    const id = edge.kind === 'loop' ? `loop:${edge.from}->${edge.to}` : `${edge.from}->${edge.to}`;
    const was = drawn.get(id);
    if (!source || !target) continue;
    if (was) {
      if (edge.kind === 'route') drawn.set(id, joinRoute(was, edge.route, untaken(edge, source.state, target.state, taken)));
      continue;
    }
    drawn.set(id, edgeOf(id, edge, source, target, taken));
  }
  return [...drawn.values()];
}

/**
 * Whether nothing travels an edge: the step it leaves was omitted, or, of a route edge, its condition took another route or its target was
 * skipped.
 */
const untaken = (edge: Frozen<GraphEdge>, source: StepState, target: StepState, taken: ReadonlyMap<string, string>) =>
  source === 'omitted' || (edge.kind === 'route' && (target === 'skipped' || (taken.get(edge.from) ?? edge.route) !== edge.route));

/** A second route between the same two steps, on the edge drawn for the first: both routes on its label, taken where either is. */
const joinRoute = (edge: CanvasEdge, route: string, off: boolean) => ({
  ...edge,
  label: edge.label ? `${edge.label} · ${route}` : route,
  untaken: edge.untaken && off,
});

/** One edge of the graph as the canvas draws it, between `source` and `target` (`edgesOf`). */
function edgeOf(id: string, edge: Frozen<GraphEdge>, source: EdgeStep, target: EdgeStep, taken: ReadonlyMap<string, string>) {
  if (edge.kind === 'loop')
    return {
      id,
      source: edge.from,
      target: edge.to,
      kind: 'loop',
      state: source.roundDue ? 'running' : 'to-come',
      label: loopLabel([source.note, target.note], edge.rounds),
      untaken: false,
    } satisfies CanvasEdge;
  return {
    id,
    source: edge.from,
    target: edge.to,
    kind: 'after',
    state: edgeState(satisfiesAfter(source.state), target.state),
    label: edge.kind === 'route' ? edge.route : null,
    untaken: untaken(edge, source.state, target.state, taken),
  } satisfies CanvasEdge;
}

/**
 * The round a note puts a step of a loop on — `round 2 of 3`, `round 3 of 3, and it asked again — …`, `round 4 asked (…) — …`
 * — and its cap when it says one.
 */
const ROUND = /^round (\d+)(?: of (\d+))?/;

/**
 * `round n of N` for a loop past its first round, off the notes the CLI's `ls` prints: the looping step's first, where a round due
 * and a loop out of rounds are said, then its target's, which is filed first each round. Null while the loop is on its first.
 * N is the note's, else the loop's `rounds`: a round a person asked for past the cap reads `round 4 of 3`.
 * @param notes The notes, the looping step's first and then its target's, null for a step with none.
 * @param rounds The loop's cap of rounds, from the graph.
 */
export function loopLabel(notes: ReadonlyArray<string | null>, rounds: number) {
  for (const note of notes) {
    const m = note ? ROUND.exec(note) : null;
    if (m && Number(m[1]) > 1) return `round ${m[1]} of ${m[2] ?? rounds}`;
  }
  return null;
}

/** The handles a `loop` edge leaves its looping step by and comes into its target by: under each node (`StepNode`). */
export const LOOP_SOURCE = 'loop-out';
export const LOOP_TARGET = 'loop-in';

/**
 * An edge's colour, its arrow's and its travelling dot's too, each theme's in styles.css: the running colour while work moves
 * along it — a loop's edge back too, while its round is due — else a loop's own, and the rest's for work done and to come.
 * @param state What the edge says.
 * @param loop Whether the edge is a loop's.
 */
export function edgeStroke(state: EdgeState, loop: boolean) {
  if (state === 'running') return 'var(--edge-running)';
  if (loop) return 'var(--edge-loop)';
  return state === 'done' ? 'var(--edge-done)' : 'var(--edge-to-come)';
}

/**
 * An edge's line, on the canvas and in its legend alike: dashed while what it stands for is still to happen — work to come,
 * and a loop's edge back, always — and a little heavier while work moves along it.
 * @param state What the edge says.
 * @param loop Whether the edge is a loop's.
 */
export const edgeLine = (state: EdgeState, loop: boolean) => ({
  strokeWidth: state === 'running' ? 2 : 1.5,
  ...(loop || state === 'to-come' ? { strokeDasharray: '5 4' } : {}),
});

/** How far below the lower of its ends a `loop` edge dips: under the row, and clear of the node's own border. */
export const LOOP_DEPTH = 44;

/**
 * A `loop` edge's path, from under its looping step to under its target: straight down from one, beneath the row, and up
 * into the other, where its arrow points. A cubic whose control points sit below both ends, at the height that puts its middle
 * (at t = ½, ⅛ of each end and ⅜ of each control point), where the label goes, `depth` below the lower end.
 * @param source Where the edge leaves its looping step, in the canvas's coordinates.
 * @param target Where it comes into its target, in the canvas's coordinates.
 * @param depth How far below the lower end the path dips, in the canvas's units; `LOOP_DEPTH` by default.
 */
export function loopPath(source: Point, target: Point, depth = LOOP_DEPTH) {
  const bottom = Math.max(source.y, target.y) + depth;
  const control = (bottom - (source.y + target.y) / 8) / 0.75;
  return {
    path: `M ${source.x},${source.y} C ${source.x},${control} ${target.x},${control} ${target.x},${target.y}`,
    labelX: (source.x + target.x) / 2,
    labelY: bottom,
  };
}
