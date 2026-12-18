/** A run's graph as the board draws it, read off `objects`' (`ObjectGraph`, `GraphEdge`, `GraphNode`). */
import type { GraphEdge as GraphEdgeAnswer, ObjectGraph } from 'objects';

export type { GraphNode } from 'objects';

/** An edge between steps the board draws as a line: every kind but `consumes`, what a step is handed. */
export type GraphEdge = Exclude<GraphEdgeAnswer, { kind: 'consumes' }>;

/** What a step is handed: drawn as a picked node's handoff (`handoffsOf`), never as a line. */
export type ConsumesEdge = Extract<GraphEdgeAnswer, { kind: 'consumes' }>;

/** The steps the run's card leads to, every edge between steps the board draws, and apart from them each thing a step is handed. */
export type RunGraph = Omit<ObjectGraph, 'edges'> & { edges: GraphEdge[]; handoffs?: ConsumesEdge[] };
