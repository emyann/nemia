/**
 * How the board lays out and draws a small graph (`GraphMark`, apps/web, src/lib/graphMark.ts): where each node of a workflow's graph
 * stands at a size (`markLayout`), and how each line between two nodes is drawn (`markLine`, rule C).
 *
 * The layout reads the graph alone, never a run's states, so a workflow and a run of it are drawn on one layout. Nothing is hidden to
 * fit: every node is drawn once, at the graph's natural width, and no column or lane is folded into a count. A node stands right of
 * every node its `after` and `route` edges come from; a loop orders nothing; a consumes edge is never drawn. A graph listed without its
 * edges, or whose edges hold a cycle, is drawn in its nodes' order, a column each, with no line.
 *
 * A line says whether it has happened: a walked edge is solid, a choice not made yet dashed, a lane not taken dashed and faded, a loop
 * gone round solid violet. Without a run, every line is ink: solid where the next node always runs, dashed for a route or a loop.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import type { NodeKind } from 'objects';
import { columnsOf } from '../src/lib/markColumns.ts';
import { loopLevels, loopPath, orderPath } from '../src/lib/markPaths.ts';
import type { StepMark } from './step-mark.contract.ts';

/** How large a graph is drawn: `xs` no names, `s` names in small caps, `m` names with what is said under each. */
export type MarkSize = 'xs' | 's' | 'm';

/** A node of the graph: its name, its kind, and the word it is named by (its name, or the workflow a workflow node starts). */
export type MarkNode = { name: string; kind: NodeKind; word: string };

/** An edge of the graph as it is served, consumes edges among them. */
export type MarkEdge = { from: string; to: string; kind: 'after' | 'consumes' | 'loop' | 'route' };

/** Where a node's name is written: nowhere (`xs`), under its node, or at its side (an end of the graph, at `s`). */
export type MarkLabel = 'none' | 'below' | 'side';

/** A node laid out: its column (left first) and its row in that column, its centre in pixels, and where its name goes. */
export type MarkPoint = { name: string; kind: NodeKind; column: number; row: number; x: number; y: number; label: MarkLabel };

/** A line drawn between two nodes: its ends, its kind, and its path in the graph's pixels (a loop's above the row). */
export type MarkLine = { from: string; to: string; kind: 'after' | 'loop' | 'route'; path: string };

/** A graph laid out: every node, every line, the room they take, and the cycle that left it with no line, said; null for none. */
export type MarkLayout = { points: MarkPoint[]; lines: MarkLine[]; width: number; height: number; cycle: string | null };

const drawnEdge = (nodes: readonly MarkNode[], edge: MarkEdge) =>
  edge.kind !== 'consumes' && nodes.some((node) => node.name === edge.from) && nodes.some((node) => node.name === edge.to);

const ordering = (edge: MarkEdge) => edge.kind === 'after' || edge.kind === 'route';

const unordered = (edges: readonly MarkEdge[] | null, layout: MarkLayout) => edges === null || layout.cycle !== null;

/**
 * What `markLayout` leans on of the layering it calls (`columnsOf`, `lib/markColumns.ts`, which reads `lib/layout.ts`'s `layers` and a
 * `catch` the verifier does not read), declared here and held on real graphs by `test/graph-mark.test.ts` (`brokenOn`): without edges
 * there are no columns; with a cycle there are none and it is said; else each node stands in one column once, right of every node an
 * `after` or `route` edge between two nodes comes from.
 */
export const columnsAssumed = assume<
  [names: readonly string[], edges: readonly MarkEdge[] | null],
  { columns: string[][] | null; cycle: string | null }
>(columnsOf, {
  pure: true,
  ensures: {
    noEdgesNoColumns: {
      description: 'A graph listed without its edges has no columns and no cycle',
      condition: ({ input: [, edges], output }) => edges !== null || (output.columns === null && output.cycle === null),
    },
    aCycleHasNoColumns: {
      description: 'A cycle leaves no columns, and a graph with edges has columns exactly when it has none',
      condition: ({ input: [, edges], output }) => edges === null || (output.columns === null) === (output.cycle !== null),
    },
    eachNodeInOneColumnOnce: {
      description: 'Each node stands in one column, once',
      condition: ({ input: [names], output }) =>
        output.columns === null ||
        (names.every((name) => output.columns?.some((column) => column.includes(name))) &&
          output.columns.every((column, c) =>
            column.every(
              (name, i) =>
                column.every((other, j) => i === j || other !== name) && output.columns?.every((one, d) => c === d || !one.includes(name)),
            ),
          )),
    },
    rightOfWhatItWaitsOn: {
      description: 'A node stands right of every node an after or route edge between two nodes comes from',
      condition: ({ input: [names, edges], output }) =>
        output.columns === null ||
        (edges ?? []).every(
          (edge) =>
            !ordering(edge) ||
            !names.includes(edge.from) ||
            !names.includes(edge.to) ||
            output.columns?.every((to, i) =>
              output.columns?.every((from, j) => !(to.includes(edge.to) && from.includes(edge.from)) || j < i),
            ),
        ),
    },
  },
});

/** A node as a path reads it, and a size as a path reads it (`lib/markPaths.ts`). */
type PathNode = { x: number; y: number; blocked: boolean };
type PathSize = { px: number; h: number; pad: number };

/**
 * What `markLayout` leans on of the paths (`lib/markPaths.ts`), declared here and held on real graphs by `test/graph-mark.test.ts`: no
 * segment of a line meets a node's name, and loops whose spans overlap stand at different heights. Each loop has one height.
 */
export const loopLevelsAssumed = assume<[spans: ReadonlyArray<readonly [number, number]>], number[]>(loopLevels, {
  pure: true,
  ensures: {
    oneLevelEach: {
      description: 'Each loop has a height of its own',
      condition: ({ input: [spans], output }) => output.length === spans.length,
    },
  },
});

/** The path of a line that goes in order, as a string of the graph's pixels. */
export const orderPathAssumed = assume<[a: PathNode, b: PathNode, g: PathSize], string>(orderPath, { pure: true });

/** The path of a loop, as a string of the graph's pixels. */
export const loopPathAssumed = assume<[a: PathNode, b: PathNode, y: number, g: PathSize], string>(loopPath, { pure: true });

/**
 * The laws of `markLayout` held by a test (`test/graph-mark.test.ts`) and not by the verifier: it ran past ten minutes on `markLayout`
 * (tsverify 0.10.3), its columns, loops and paths reaching far beyond four nodes, so CI's `contracts` job could not hold it. No function
 * takes an `Implementation` of it; the test runs each law on the real function over the graphs the board draws, at each size.
 */
export const markLayoutTestedSpec = spec<(nodes: readonly MarkNode[], edges: readonly MarkEdge[] | null, size: MarkSize) => MarkLayout>({
  open: ['output.cycle'],
  requires: ({ input: [nodes] }) => nodes.every((node, i) => nodes.every((other, j) => i === j || other.name !== node.name)),
  ensures: {
    everyNodeDrawnOnce: {
      description: 'Every node of the graph is drawn, once, by its kind: none is folded or left out',
      condition: ({ input: [nodes], output }) =>
        output.points.length === nodes.length &&
        nodes.every((node) => output.points.some((point) => point.name === node.name && point.kind === node.kind)),
    },
    noTwoShareAPlace: {
      description: 'No two nodes stand at the same place',
      condition: ({ output }) => output.points.every((p, i) => output.points.every((q, j) => i === j || p.x !== q.x || p.y !== q.y)),
    },
    insideItsBox: {
      description: 'Every node stands inside the room the graph takes: the graph is as wide and as tall as what it draws',
      condition: ({ output }) =>
        output.points.every((point) => point.x > 0 && point.x < output.width && point.y > 0 && point.y < output.height),
    },
    aColumnIsOneUpright: {
      description: 'The nodes of one column share their x, and no two columns do',
      condition: ({ output }) => output.points.every((p) => output.points.every((q) => (p.column === q.column) === (p.x === q.x))),
    },
    rightOfWhatItWaitsOn: {
      description: 'Laid out by its edges, a node stands in a column right of every node its after and route edges come from',
      condition: ({ input: [nodes, edges], output }) =>
        unordered(edges, output) ||
        (edges ?? []).every(
          (edge) =>
            !ordering(edge) ||
            !drawnEdge(nodes, edge) ||
            output.points.every((p) => output.points.every((q) => p.name !== edge.from || q.name !== edge.to || p.column < q.column)),
        ),
    },
    everyEdgeButInputIsALine: {
      description: 'Laid out by its edges, every edge between two of its nodes is a line, but a consumes edge, which is never drawn',
      condition: ({ input: [nodes, edges], output }) =>
        unordered(edges, output) ||
        (edges ?? []).every(
          (edge) =>
            !drawnEdge(nodes, edge) ||
            output.lines.some((line) => line.from === edge.from && line.to === edge.to && line.kind === edge.kind),
        ),
    },
    noLineItHasNoEdgeFor: {
      description: 'Every line drawn is an edge of the graph between two of its nodes',
      condition: ({ input: [nodes, edges], output }) =>
        output.lines.every((line) =>
          (edges ?? []).some((edge) => edge.from === line.from && edge.to === line.to && edge.kind === line.kind && drawnEdge(nodes, edge)),
        ),
    },
    inItsOrderWithoutAnOrder: {
      description: 'A graph listed without its edges, or whose edges hold a cycle, is drawn in its order, a column each, with no line',
      condition: ({ input: [nodes, edges], output }) =>
        !unordered(edges, output) ||
        (output.lines.length === 0 &&
          output.points.every((point) => point.row === 0 && nodes.some((node, i) => node.name === point.name && point.column === i))),
    },
    aCycleOnlyOfEdges: {
      description: 'A graph listed without its edges is said to hold no cycle: what to do about it is the part’s to say',
      condition: ({ input: [, edges], output }) => edges !== null || output.cycle === null,
    },
    noNamesAtXs: {
      description: 'At xs no node is named',
      condition: ({ input: [, , size], output }) => size !== 'xs' || output.points.every((point) => point.label === 'none'),
    },
    everyNodeNamedAboveXs: {
      description: 'At s and m every node is named',
      condition: ({ input: [, , size], output }) => size === 'xs' || output.points.every((point) => point.label !== 'none'),
    },
    namesApart: {
      description:
        'At s two nodes of one row stand a column pitch of 84 pixels apart for each column between them: it holds a name of nine letters and the gap of eight pixels, so neighbouring names do not touch',
      condition: ({ input: [, , size], output }) =>
        size !== 's' || output.points.every((p) => output.points.every((q) => p.row !== q.row || p.column >= q.column || q.x - p.x >= 84)),
    },
    aSideNameOnlyAtS: {
      description: 'Only at s is a node named at its side',
      condition: ({ input: [, , size], output }) => size === 's' || output.points.every((point) => point.label !== 'side'),
    },
    aSideNameOnlyForAnEnd: {
      description:
        'A node named at its side is an end of the graph: no after or route edge leaves it, and nothing stands right of it in its row',
      condition: ({ input: [nodes, edges], output }) =>
        output.points.every(
          (point) =>
            point.label !== 'side' ||
            (!(edges ?? []).some((edge) => edge.from === point.name && ordering(edge) && drawnEdge(nodes, edge)) &&
              !output.points.some((other) => other.row === point.row && other.column > point.column)),
        ),
    },
  },
});

/** `markLayout`'s type, which src/lib/graphMark.ts takes: a plain function type, its laws are `markLayoutTestedSpec`'s. */
export type MarkLayoutOf = (nodes: readonly MarkNode[], edges: readonly MarkEdge[] | null, size: MarkSize) => MarkLayout;

/**
 * A line as rule C reads it: its kind, the marks of the nodes at its ends (null for a workflow alone), whether it is a lane not taken,
 * and whether it is a loop gone round.
 */
export type MarkLineFacts = {
  kind: 'after' | 'loop' | 'route';
  from: StepMark | null;
  to: StepMark | null;
  untaken: boolean;
  goneRound: boolean;
};

/** The ink a line is drawn in: the walked line's, the quieter one of a line ahead, or the hue of work for a loop gone round. */
export type LineInk = 'gone' | 'ahead' | 'alive';

/** How a line is drawn: dashed or solid, its ink, and whether it fades to 35%. */
export type LineDrawn = { dashed: boolean; ink: LineInk; faded: boolean };

/** The marks of a node the run has reached: done, at work, waiting on you, failed or stopped. */
const started = (mark: StepMark | null) => mark === 'done' || mark === 'alive' || mark === 'yours' || mark === 'failure' || mark === 'rest';

/** The run walked the edge: the node it leaves is done and the one it enters has started. */
const walked = (line: MarkLineFacts) => line.from === 'done' && started(line.to);

const ofARun = (line: MarkLineFacts) => line.from !== null;

const markLineSpec = spec<(line: MarkLineFacts) => LineDrawn>({
  requires: ({ input: [line] }) =>
    (line.from === null) === (line.to === null) && (!line.untaken || line.kind === 'route') && (!line.goneRound || line.kind === 'loop'),
  ensures: {
    inkAloneWithoutARun: {
      description: 'Without a run every line is ink: solid where the next node always runs, dashed for a route or a loop, never faded',
      condition: ({ input: [line], output }) =>
        ofARun(line) || (output.ink === 'gone' && !output.faded && output.dashed === (line.kind !== 'after')),
    },
    walkedIsSolid: {
      description: 'An edge the run has walked is solid, in the ink of what has happened',
      condition: ({ input: [line], output }) =>
        !ofARun(line) || line.kind === 'loop' || line.untaken || !walked(line) || (!output.dashed && output.ink === 'gone'),
    },
    aheadOnALineThatAlwaysRunsIsSolidAndQuiet: {
      description: 'An after edge the run has not walked yet stays solid, in the quieter ink',
      condition: ({ input: [line], output }) =>
        !ofARun(line) || line.kind !== 'after' || walked(line) || (!output.dashed && output.ink === 'ahead'),
    },
    aChoiceNotMadeIsDashed: {
      description: 'A route the run has not walked and its condition has not turned down is dashed, in the quieter ink, not faded',
      condition: ({ input: [line], output }) =>
        !ofARun(line) ||
        line.kind !== 'route' ||
        line.untaken ||
        walked(line) ||
        (output.dashed && output.ink === 'ahead' && !output.faded),
    },
    aLaneNotTakenFades: {
      description: 'A lane its condition did not take stays dashed and fades',
      condition: ({ input: [line], output }) => !ofARun(line) || !line.untaken || (output.dashed && output.faded && output.ink === 'ahead'),
    },
    aLoopGoneRoundIsSolidViolet: {
      description: 'A loop the run has gone round is solid, in the hue of work',
      condition: ({ input: [line], output }) => !ofARun(line) || !line.goneRound || (!output.dashed && output.ink === 'alive'),
    },
    aLoopNotGoneRoundIsDashed: {
      description: 'A loop the run has not gone round is dashed, in the quieter ink',
      condition: ({ input: [line], output }) =>
        !ofARun(line) || line.kind !== 'loop' || line.goneRound || (output.dashed && output.ink === 'ahead'),
    },
    onlyALaneNotTakenFades: {
      description: 'Nothing fades but a lane its condition did not take',
      condition: ({ input: [line], output }) => !output.faded || (ofARun(line) && line.untaken),
    },
    violetOnlyForALoopGoneRound: {
      description: 'Nothing is drawn in the hue of work but a loop the run has gone round',
      condition: ({ input: [line], output }) => output.ink !== 'alive' || (ofARun(line) && line.goneRound),
    },
  },
});

/** `markLine`'s type, which src/lib/graphMark.ts takes. */
export type MarkLineOf = Implementation<typeof markLineSpec>;
