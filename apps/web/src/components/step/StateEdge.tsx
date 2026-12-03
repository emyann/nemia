import { BaseEdge, EdgeLabelRenderer, EdgeText, getBezierPath, type Edge, type EdgeProps } from '@xyflow/react';
import { edgeLine, edgeStroke, loopPath, TRAVEL_SECONDS, type EdgeState, type Packet } from '../../lib/canvas';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { PacketChip } from './PacketChip';

/**
 * What an edge on a canvas is drawn from: what it says (`CanvasEdge.state`), whether it is a loop's edge back, whether its route was not
 * taken, and the packet a step handed along it, if one.
 */
type StateEdgeData = { state: EdgeState; loop: boolean; untaken?: boolean; packet?: Packet };
export type StateFlowEdge = Edge<StateEdgeData, 'state'>;

/**
 * Every edge on the canvases, drawn from what it says: to come, dashed and still; done, solid; running, in the running
 * colour, with a dot travelling its path (`Travelling`). An `after` edge is React Flow's bezier between the nodes' sides. A
 * loop's edge back curves beneath the row from under its looping step (`loopPath`), dashed, with the round it is on beside
 * it, and moves as a running edge does while its round is due. Its arrow is the `markerEnd` `stepEdges` gives it, in its colour.
 * Its label is drawn after the dot, so the dot passes under the round and not over its words. A route its condition did not take is thin
 * and faint (`UNTAKEN`), its label kept. An edge that carries a packet draws it as a chip at its middle (`PacketChip`), under its label
 * where it has one.
 */
export function StateEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  label,
  data,
}: EdgeProps<StateFlowEdge>) {
  const { state, loop, untaken = false, packet } = data ?? { state: 'to-come', loop: false };
  const { path, labelX, labelY } = loop
    ? loopPath({ x: sourceX, y: sourceY }, { x: targetX, y: targetY })
    : bezier(getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition }));
  const stroke = edgeStroke(state, loop);
  return (
    <>
      <BaseEdge
        path={path}
        markerEnd={markerEnd}
        data-state={state}
        data-untaken={untaken || undefined}
        style={{ stroke, ...edgeLine(state, loop), ...(untaken ? UNTAKEN : {}) }}
      />
      {state === 'running' && <Travelling path={path} colour={stroke} />}
      <EdgeText
        x={labelX}
        y={labelY}
        label={label}
        labelStyle={{ fontSize: 'var(--md-sys-typescale-label-small-size)' }}
        labelBgPadding={[4, 2]}
        labelBgBorderRadius={3}
      />
      {packet && (
        <EdgeLabelRenderer>
          <PacketChip packet={packet} x={labelX} y={label ? labelY + 18 : labelY} />
        </EdgeLabelRenderer>
      )}
    </>
  );
}

/** A route not taken: a hairline, faint, dashed as work that will not come. */
const UNTAKEN = { strokeWidth: 0.75, opacity: 0.4 } as const;

const bezier = ([path, labelX, labelY]: ReturnType<typeof getBezierPath>) => ({ path, labelX, labelY });

/**
 * The one animation on the canvases, React Flow's animated SVG edge: a dot in `colour` travelling `path` with `animateMotion`,
 * over and over. Nothing at all where the person asked for reduced motion: there the colour and the arrow say it alone.
 */
export function Travelling({ path, colour }: { path: string; colour: string }) {
  if (useReducedMotion()) return null;
  return (
    <circle r={3.5} fill={colour} stroke="var(--xy-background-color)" strokeWidth={1.5} pointerEvents="none">
      <animateMotion dur={`${TRAVEL_SECONDS}s`} repeatCount="indefinite" path={path} />
    </circle>
  );
}
