/**
 * How a small graph is laid out and how its lines are drawn (`GraphMark`, `components/look/GraphMark.tsx`): where each node stands at
 * a size (`markLayout`) and whether each line has happened (`markLine`, rule C). `markLine`'s laws are proved by
 * `contracts/graph-mark.contract.ts`, `markLayout`'s are tested, not proved (`markLayoutTestedSpec` there: the verifier runs out of time
 * on it), and `graphColumn`'s fitting law likewise (`graphColumnTestedSpec`); both are held on real graphs by
 * `test/graph-mark.test.ts`. Pure.
 *
 * The layout reads the graph alone, never a run's states, so a workflow and a run of it are drawn on one layout, whole and at its natural
 * width: nothing is folded. The columns are `layers`' (`lib/layout.ts`), a node standing right of every node it waits on.
 */
import type { GraphColumnOf } from '../../contracts/graph-column.contract.ts';
import type { MarkEdge, MarkLayout, MarkLayoutOf, MarkLineOf, MarkNode, MarkPoint, MarkSize } from '../../contracts/graph-mark.contract.ts';
import type { ObjectGraph } from 'objects';
import type { GraphEdge, RunGraph } from './api/graph.ts';
import type { RunView } from './api/judged.ts';
import type { Frozen } from 'ui/facts/frozen';
import { columnsOf } from './markColumns.ts';
import { loopLevels, loopPath, orderPath } from './markPaths.ts';
import { stepState } from './status.ts';

/** A gate of the run as the graph draws it: its step, whose approval is after it. */
export type GraphGate = { step: string };

/** What a card says of a run the api listed without its graph: which way its steps go is not known here, and a restart tells it. */
export const UNGRAPHED = "Listed without its steps' graph by an api older than this board: restart the api, then reload the page.";

/**
 * A run's steps as its flow reads them, off the list's record of it: each one's name, its state, its note and whether its round is due.
 * @param run The run: its steps, when it was called off, and its hold where it has one.
 */
export const flowSteps = (run: {
  steps: ReadonlyArray<
    Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via' | 'note' | 'roundDue'> &
      Partial<Pick<RunView['steps'][number], 'pendingAsk'>>
  >;
  cancelledAt: string | null;
  holding?: RunView['holding'];
}) =>
  run.steps.map((step) => ({
    name: step.name,
    state: stepState(step, run.cancelledAt !== null, run.holding != null),
    note: step.note,
    roundDue: step.roundDue,
  }));

/**
 * What each size draws by, in pixels: the column pitch `px` (at S it holds a step's name of nine letters, `implement`, and the gap of eight
 * pixels between two names: `namesApart` in `contracts/graph-mark.contract.ts`), the row pitch `py`, the node's scale `k` and its
 * half-size in whole pixels `h`, the room round the graph `pad`, how far a loop runs above its row `loopUp`, the room under a row for its
 * names `label`, the room before the first column for its names `lead`, and the steps between the heights of loops `gap`; `near` is the row
 * pitch where each row's names stand at its nodes' side, and `lane` the room one lane of a picked node's hand-offs takes under a row.
 */
export const GEOMETRY = {
  xs: { px: 32, py: 14, k: 0.7, h: 6, pad: 7, loopUp: 9, label: 0, lead: 0, gap: 4, near: 14, lane: 10 },
  s: { px: 84, py: 34, k: 0.95, h: 8, pad: 10, loopUp: 22, label: 18, lead: 20, gap: 12, near: 21, lane: 16 },
  m: { px: 168, py: 76, k: 1.25, h: 10, pad: 14, loopUp: 30, label: 50, lead: 38, gap: 14, near: 40, lane: 20 },
} as const satisfies Record<MarkSize, object>;

/**
 * The room kept beside a node for the count of what it makes or is handed, two figures wide, in pixels: in a name at its side, and at xs,
 * where nothing is named, right of a node that ends the graph.
 */
const COUNT_ROOM = 18;

/**
 * The room kept beside a join for how many of its parts are done, `12/15` wide, in pixels, and what of it an xs column is short of, by
 * which the columns after the join stand further right.
 */
const JOIN_ROOM = 40;
const JOIN_SHIFT = 24;

/** The room kept for the count a node says beside its glyph, in pixels; none for a node that counts nothing. */
const countRoom = (node: MarkNode) => {
  if (node.kind === 'join') return JOIN_ROOM;
  return node.kind === 'card' || node.forEach !== undefined ? COUNT_ROOM : 0;
};

const ordering = (edge: MarkEdge) => edge.kind === 'after' || edge.kind === 'route';

/**
 * A graph's nodes and lines laid out at `size`: a column for each depth of what a node waits on, a row for each node of a column, a
 * line for each edge but an input's, a loop above the row. A graph with no edges, or a cycle, is a column each with no line.
 * @param nodes The graph's nodes in its order, each by name, kind and the word it is named by.
 * @param edges The graph's edges, or null for a graph listed without them.
 * @param size How large it is drawn.
 * @param under The room kept under each row, in pixels, for the lanes its hand-offs run in: none unless a pick is made.
 */
export const markLayout: MarkLayoutOf = (nodes, edges, size, under = 0) => {
  const g = GEOMETRY[size];
  const h = g.h;
  const names = nodes.map((node) => node.name);
  const { columns, cycle } = columnsOf(names, edges);
  const drawn = (edges ?? []).filter((edge) => edge.kind !== 'consumes' && names.includes(edge.from) && names.includes(edge.to));
  const standing = columns ?? nodes.map((node) => [node.name]);
  const coordinates = standing.flatMap((column, c) => column.map((name, r) => ({ name, column: c, row: r })));
  const placed = nodes.map((node) => {
    const here = coordinates.find((one) => one.name === node.name);
    return { node, column: here?.column ?? 0, row: here?.row ?? 0 };
  });
  const named = size !== 'xs';
  const sideOf = (one: { node: MarkNode; column: number; row: number }) =>
    size === 's' &&
    columns !== null &&
    !drawn.some((edge) => edge.from === one.node.name && ordering(edge)) &&
    !placed.some((other) => other.row === one.row && other.column > one.column);
  const sides = placed.map(sideOf);
  const joinsBefore = (column: number) =>
    named ? 0 : standing.slice(0, column).filter((_, c) => placed.some((one) => one.column === c && one.node.kind === 'join')).length;
  const xOf = (column: number) => g.pad + h + 4 + g.lead + column * g.px + joinsBefore(column) * JOIN_SHIFT;
  const loops = drawn.filter((edge) => edge.kind === 'loop');
  const blocked = (name: string) => {
    const here = placed.find((one) => one.node.name === name);
    return placed.some((up) => up.column === here?.column && up.row < (here?.row ?? 0));
  };
  const half = (name: string, toward: number) =>
    2 * (placed.find((one) => one.node.name === name)?.column ?? 0) + (blocked(name) ? toward : 0);
  const levels = loopLevels(
    loops.map((edge) => [Math.min(half(edge.from, 1), half(edge.to, -1)), Math.max(half(edge.from, 1), half(edge.to, -1))]),
  );
  const deepest = levels.find((one) => levels.every((other) => other <= one)) ?? 0;
  const top = g.pad + h + (loops.length > 0 ? g.loopUp + g.gap * deepest : 0);
  const tight =
    named &&
    placed.every(
      (one) => one.row === 0 || placed.some((up, j) => up.column === one.column && up.row === one.row - 1 && sides.at(j) === true),
    );
  const pitch = (tight ? g.near : g.py) + under;
  const points: MarkPoint[] = placed.map((one, i) => ({
    name: one.node.name,
    kind: one.node.kind,
    column: one.column,
    row: one.row,
    x: xOf(one.column),
    y: top + one.row * pitch,
    label: !named ? 'none' : sides.at(i) ? 'side' : 'below',
  }));
  const wordW = (node: MarkNode) => node.word.length * (node.kind === 'workflow' ? 8 : 7) + 4 + countRoom(node);
  const sideRights = placed.flatMap((one, i) => {
    const x = xOf(one.column);
    if (sides.at(i)) return [x + h + 6 + wordW(one.node) + g.pad];
    return !named && countRoom(one.node) > 0 ? [x + h + 2 + countRoom(one.node)] : [];
  });
  const base = xOf(standing.length - 1) + h + 4 + g.lead + g.pad;
  const widest = sideRights.find((one) => sideRights.every((other) => other <= one)) ?? 0;
  const right = widest > base ? widest : base;
  const lastRow = placed.find((one) => placed.every((other) => other.row <= one.row))?.row ?? 0;
  const lastBelow = placed.some((one, i) => one.row === lastRow && !sides.at(i));
  const height = top + lastRow * pitch + h + (lastBelow ? g.label : 0) + under + g.pad;
  const at = (name: string) => points.find((point) => point.name === name);
  const lines = drawn.map((edge, i) => {
    const a = at(edge.from);
    const b = at(edge.to);
    const kind = edge.kind === 'loop' ? 'loop' : edge.kind === 'route' ? 'route' : 'after';
    if (!a || !b) return { from: edge.from, to: edge.to, kind, path: '' } as const;
    if (kind === 'loop') {
      const nth = drawn.slice(0, i).filter((other) => other.kind === 'loop').length;
      const y = top - h - g.loopUp + 3 - g.gap * (levels.at(nth) ?? 0);
      const path = loopPath({ ...a, blocked: blocked(a.name) }, { ...b, blocked: blocked(b.name) }, y, g);
      return { from: edge.from, to: edge.to, kind, path } as const;
    }
    const path = orderPath({ ...a, blocked: false }, { ...b, blocked: false }, g);
    return { from: edge.from, to: edge.to, kind, path } as const;
  });
  const layout: MarkLayout = { points, lines: columns === null ? [] : lines, width: right, height, cycle };
  return layout;
};

/**
 * The graph's edges a run draws or lays out: every kind but an input's, which no graph draws; null for a graph listed without them.
 * @param graph The graph a run or a workflow serves.
 */
export const drawnEdges = (graph: Frozen<ObjectGraph> | Frozen<RunGraph> | undefined) =>
  Array.isArray((graph as { edges?: unknown } | undefined)?.edges)
    ? ((graph as Frozen<ObjectGraph>).edges.filter((edge) => edge.kind !== 'consumes') as GraphEdge[])
    : null;

/**
 * The nodes a graph is drawn from: the graph's own where it serves them, else a run's steps.
 * @param graph The graph a run or a workflow serves.
 * @param steps The run's steps, for a graph listed without nodes.
 */
export const markNodesOf = (graph: Frozen<ObjectGraph> | Frozen<RunGraph> | undefined, steps: ReadonlyArray<{ name: string }>) => {
  const served = (graph as Partial<Frozen<ObjectGraph>> | undefined)?.nodes;
  const nodes: MarkNode[] = Array.isArray(served)
    ? served.map((node) => ({
        name: node.name,
        kind: node.kind,
        word: node.kind === 'workflow' ? (node.workflow ?? node.name) : node.name,
        forEach: node.forEach,
      }))
    : steps.map((step) => ({ name: step.name, kind: 'step' as const, word: step.name }));
  return nodes;
};

/**
 * How wide a run's graph is drawn at `size`, in whole pixels: the width `GraphMark` lays it out at.
 * @param run The run's graph and steps.
 * @param size How large it is drawn.
 */
export const markWidthOf = (run: { graph: Frozen<RunGraph>; steps: ReadonlyArray<{ name: string }> }, size: MarkSize) =>
  Math.ceil(markLayout(markNodesOf(run.graph, run.steps), drawnEdges(run.graph), size).width);

/**
 * How tall a run's graph is drawn at `size`, in whole pixels: the height `GraphMark` lays it out at.
 * @param run The run's graph and steps.
 * @param size How large it is drawn.
 */
export const markHeightOf = (run: { graph: Frozen<RunGraph>; steps: ReadonlyArray<{ name: string }> }, size: MarkSize) =>
  Math.ceil(markLayout(markNodesOf(run.graph, run.steps), drawnEdges(run.graph), size).height);

/**
 * How wide the runs table's graph column is: as wide as the widest graph, so every graph is whole and the columns line up. That it is no
 * wider than the widest graph is proved by `contracts/graph-column.contract.ts`;
 * that it fits every graph is tested (`graphColumnTestedSpec`).
 * @param widths Each row's graph width, in pixels.
 */
export const graphColumn: GraphColumnOf = (widths) => widths.find((one) => widths.every((other) => other <= one)) ?? 0;

/**
 * How a line is drawn (rule C): ink alone without a run; with one, solid and in the walked ink where the run has gone, a loop gone
 * round solid in the hue of work, a lane not taken dashed and faded, a choice not made yet dashed, and an edge that always runs solid.
 * @param line The line's kind, the marks at its ends (null without a run), and whether it is a lane not taken or a loop gone round.
 */
export const markLine: MarkLineOf = (line) => {
  if (line.from === null) return { dashed: line.kind !== 'after', ink: 'gone', faded: false };
  if (line.goneRound) return { dashed: false, ink: 'alive', faded: false };
  if (line.kind === 'loop') return { dashed: true, ink: 'ahead', faded: false };
  if (line.untaken) return { dashed: true, ink: 'ahead', faded: true };
  const walked =
    line.from === 'done' &&
    (line.to === 'done' || line.to === 'alive' || line.to === 'half' || line.to === 'yours' || line.to === 'failure' || line.to === 'rest');
  if (walked) return { dashed: false, ink: 'gone', faded: false };
  return { dashed: line.kind === 'route', ink: 'ahead', faded: false };
};
