/**
 * How the lines of a small graph run (`markLayout`, `lib/graphMark.ts`): a line between rows turns in the gutter between two columns,
 * where no node's name stands, and a loop runs above the row at a height of its own. Pure.
 */

/** How far a line's vertical stands from the middle of a gutter: a route's before it, a loop's after it, so none shares a vertical. */
const LANE = 6;

/** What a path reads of a node: where it stands, and whether another node of its column stands above it. */
type PathNode = { x: number; y: number; blocked: boolean };

/** What a path reads of a size: the column pitch `px`, the node's half-size `h` and the room round the graph `pad`. */
type PathSize = { px: number; h: number; pad: number };

/**
 * The height of each loop above the row, as a count of steps: loops whose spans overlap stand at different heights, the wider higher,
 * so no two share a segment. A span is the two ends of a loop in half columns.
 * @param spans Each loop's span, its left end and its right end.
 */
export function loopLevels(spans: ReadonlyArray<readonly [number, number]>) {
  const width = (i: number) => (spans[i]?.[1] ?? 0) - (spans[i]?.[0] ?? 0);
  const narrower = (j: number, i: number) => width(j) < width(i) || (width(j) === width(i) && j < i);
  const overlap = (i: number, j: number) => (spans[i]?.[0] ?? 0) <= (spans[j]?.[1] ?? 0) && (spans[j]?.[0] ?? 0) <= (spans[i]?.[1] ?? 0);
  const step = (levels: readonly number[]) =>
    levels.map((_, i) => levels.reduce((most, level, j) => (narrower(j, i) && overlap(i, j) && level + 1 > most ? level + 1 : most), 0));
  return spans.reduce(
    (levels) => step(levels),
    spans.map(() => 0),
  );
}

/**
 * The path of a line that goes in order: straight along its row, or out of the right of `a`, across, and down or up in the gutter
 * just before `b`'s column, into the left of `b`.
 * @param a The node it leaves.
 * @param b The node it enters.
 * @param g The size's pitch and half-size.
 */
export function orderPath(a: PathNode, b: PathNode, g: PathSize) {
  const x1 = a.x + g.h + 3;
  const x2 = b.x - g.h - 3;
  if (a.y === b.y) return `M${x1} ${a.y} H${x2}`;
  return `M${x1} ${a.y} H${b.x - g.px / 2 - LANE} V${b.y} H${x2}`;
}

/**
 * The path of a loop: up out of `a` (out of its right and up the gutter after its column where a node stands above it), along the
 * height `y`, and down into `b` (into its left, down the gutter before its column, where a node stands above it).
 * @param a The node it leaves.
 * @param b The node it enters.
 * @param y The height it runs at above the row.
 * @param g The size's pitch, half-size and room round the graph.
 */
export function loopPath(a: PathNode, b: PathNode, y: number, g: PathSize) {
  const leave = a.blocked ? `M${a.x + g.h + 3} ${a.y} H${a.x + g.px / 2 + LANE} V${y}` : `M${a.x} ${a.y - g.h - 2} V${y}`;
  const into = b.blocked ? ` H${Math.max(g.pad, b.x - g.px / 2 + LANE)} V${b.y} H${b.x - g.h - 3}` : ` H${b.x} V${b.y - g.h - 2}`;
  return leave + into;
}
