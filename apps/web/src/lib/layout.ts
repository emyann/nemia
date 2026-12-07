/**
 * Where each step of a run goes on the canvas: longest-path layering from `after`, read left to right.
 *
 * A step sits one column right of the deepest step it waits on, so every edge points right and a
 * fan-in lands to the right of all of its parents. Within a column, steps are ordered top to bottom
 * by where their parents are — the mean of their places in their own columns — then by the run's
 * own order, which keeps a chain in one row and a fan-out uncrossed. A run is a handful of steps;
 * nothing here is cleverer than that.
 *
 * Pure, and it ends on any input. A cycle is refused rather than followed: `loadWorkflows` refuses
 * one before a run can start, so only a folder or record edited by hand could bring one here.
 */

type StepEdges = { name: string; after: readonly string[] };
export type Point = { x: number; y: number };

/**
 * A run's steps for the layering, off the graph the api gives: each step, in the run's order, with the steps its `after` and `route`
 * edges come from. A `loop` edge is left out: it points back, so laid out it would open a column right of the step it
 * returns to — or read as a cycle — for an edge that orders nothing.
 * @param names The run's steps, by name, in the run's order.
 * @param edges The graph's edges, each with where it comes from, where it goes and its kind.
 */
export function stepsOf(names: readonly string[], edges: ReadonlyArray<{ from: string; to: string; kind: string }>) {
  return names.map((name) => ({
    name,
    after: [...new Set(edges.filter((e) => (e.kind === 'after' || e.kind === 'route') && e.to === name).map((e) => e.from))],
  }));
}

/** Room for one node and the arrow to the next column. The nodes are drawn a fixed width to fit. */
export const COLUMN_WIDTH = 300;
/** Room for one node and the gap below it, within a column. */
export const ROW_HEIGHT = 150;

/**
 * The columns, left first, each top to bottom. An `after` naming anything but one of the run's own steps draws nothing. Each step is
 * taken once, when the last step it waits on has been (Kahn's algorithm), so every edge is visited once and the layering ends whatever
 * `after` says. Throws, naming the steps it could not place, on a cycle: a step never taken is in or behind one.
 * @param steps The run's steps, each with the steps it waits on.
 */
export function layers(steps: readonly StepEdges[]) {
  const { columns, stuck } = layering(steps);
  if (stuck.length > 0) throw new Error(cycleSaid(stuck));
  return columns;
}

/**
 * What a cycle among `stuck` says: the steps have no order to be drawn in.
 * @param stuck The steps a cycle left unplaced.
 */
export const cycleSaid = (stuck: readonly string[]) =>
  `The steps' \`after\` go round in a cycle among ${stuck.join(', ')}, so they have no order to be drawn in. ` +
  'A start refuses a folder like that; look at what changed in the workflow folder since the run started.';

/**
 * `layers`' work without its throw: the columns, left first, and the steps a cycle left unplaced (none, where there is no cycle; the
 * columns are then empty).
 * @param steps The run's steps, each with the steps it waits on.
 */
export function layering(steps: readonly StepEdges[]) {
  const order = new Map<string, number>();
  const afterOf = new Map<string, readonly string[]>();
  for (const step of steps) {
    if (order.has(step.name)) continue;
    order.set(step.name, order.size);
    afterOf.set(step.name, step.after);
  }
  const names = [...order.keys()];

  const parents = new Map(names.map((name) => [name, [...new Set(afterOf.get(name))].filter((p) => order.has(p))]));

  let depthOf = new Map(names.map((name) => [name, 0]));
  for (let pass = 0; pass < 2 * names.length; pass++)
    depthOf = new Map(names.map((name) => [name, Math.max(0, ...parents.get(name)!.map((p) => depthOf.get(p)! + 1))]));
  const stuck = names.filter((name) => depthOf.get(name)! >= names.length);
  if (stuck.length > 0) return { columns: [] as string[][], stuck };

  const depths = names.map((name) => depthOf.get(name)!).sort((a, b) => b - a);
  const deepest = depths[0] ?? -1;
  const columns: string[][] = Array.from({ length: deepest + 1 }, (_, d) => names.filter((name) => depthOf.get(name) === d));
  const place = new Map<string, number>();
  const ordered: string[][] = [];
  for (let c = 0; c < columns.length; c++) {
    const column = columns[c];
    const pull = (name: string) => mean(parents.get(name)!.map((p) => place.get(p)!));
    const sorted = c > 0 ? [...column].sort((a, b) => pull(a) - pull(b) || order.get(a)! - order.get(b)!) : column;
    for (let i = 0; i < sorted.length; i++) place.set(sorted[i], i - (sorted.length - 1) / 2);
    ordered.push(sorted);
  }
  return { columns: ordered, stuck: [] as string[] };
}

/**
 * Each step's top-left corner: the first column at x = 0, every column centred on y = 0.
 * @param steps The run's steps, each with the steps it waits on.
 */
export function layout(steps: readonly StepEdges[]) {
  const at = new Map<string, Point>();
  layers(steps).forEach((column, c) =>
    column.forEach((name, i) => at.set(name, { x: c * COLUMN_WIDTH, y: (i - (column.length - 1) / 2) * ROW_HEIGHT })),
  );
  return at;
}

/**
 * The room a layout takes: a column's width per column, and a row's height per row of its tallest column.
 * @param at Each step's top-left corner, as `layout` gives it.
 */
export function extentOf(at: ReadonlyMap<string, Point>) {
  if (!at.size) return { width: 0, height: 0 };
  const xs = [...at.values()].map((p) => p.x);
  const ys = [...at.values()].map((p) => p.y);
  return { width: Math.max(...xs) - Math.min(...xs) + COLUMN_WIDTH, height: Math.max(...ys) - Math.min(...ys) + ROW_HEIGHT };
}

const mean = (xs: readonly number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length;
