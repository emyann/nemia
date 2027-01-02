/**
 * Where a map of space puts its blocks (`spaceMap`), each as large as what it holds: filled strip by strip, every edge the share of what
 * comes before it; and how two maps stand side by side on one scale (`spaceSides`). The two edges' arithmetic is proved by
 * `contracts/space-map.contract.ts`, the two sides by `contracts/space-sides.contract.ts`, and the whole map is held by
 * `test/space-map.test.ts`. Pure.
 */
import type { PlaceIn, SideShareOf, SpaceBox } from '../../contracts/space-map.contract.ts';
import type { SpaceSides } from '../../contracts/space-sides.contract.ts';

/** The whole side of the map, in the steps a place is counted in. */
const SIDE = 10_000;

/** The least width one of two maps takes: a quarter of the room, in the same steps. */
const LEAST = 2_500;

/**
 * What a weight takes of a side, in whole ten-thousandths.
 * @public tsverify proves it through this export.
 * @param weight What is before the edge, or of the block.
 * @param total What the whole side holds, above zero.
 */
export const sideShareOf: SideShareOf = (weight: number, total: number) => Math.round((SIDE * weight) / total);

/**
 * Where an edge stands in a span, at its share of it.
 * @public tsverify proves it through this export.
 * @param from Where the span starts.
 * @param to Where it ends.
 * @param share The edge's share of the span, in ten-thousandths.
 */
export const placeIn: PlaceIn = (from: number, to: number, share: number) => from + Math.round(((to - from) * share) / SIDE);

/**
 * What each of two maps takes of the room both stand in, on one scale: its share of the width at the whole height, or, under a quarter of
 * both, a quarter of the width and as much shorter as the scale asks.
 * @param first What the first map weighs, above zero.
 * @param second What the second weighs, above zero.
 */
export const spaceSides: SpaceSides = (first: number, second: number) => {
  if (3 * first < second)
    return { first: { across: LEAST, down: sideShareOf(3 * first, second) }, second: { across: SIDE - LEAST, down: SIDE } };
  if (3 * second < first)
    return { first: { across: SIDE - LEAST, down: SIDE }, second: { across: LEAST, down: sideShareOf(3 * second, first) } };
  const across = sideShareOf(first, first + second);
  return { first: { across, down: SIDE }, second: { across: SIDE - across, down: SIDE } };
};

/** The sum of some weights. */
const sumOf = (weights: readonly number[]) => weights.reduce((sum, weight) => sum + weight, 0);

/** The edges of `weights` laid end to end from `from` to `to`: one more than there are weights, each block's end the next one's start. */
const edgesOf = (weights: readonly number[], from: number, to: number) => {
  const total = sumOf(weights);
  return [from, ...weights.map((_, at) => placeIn(from, to, sideShareOf(sumOf(weights.slice(0, at + 1)), total)))];
};

/** How many times longer than wide the worst block of a strip is, `long` and `short` the sides of the room it is cut from. */
const worstOf = (strip: readonly number[], rest: number, long: number, short: number) => {
  const total = sumOf(strip);
  const thick = (long * total) / rest;
  return Math.max(...strip.map((weight) => Math.max((thick * total) / (short * weight), (short * weight) / (thick * total))));
};

/** How many of `weights` the next strip takes: the next one joins it while the worst block gets no longer. */
const stripOf = (weights: readonly number[], long: number, short: number) => {
  const rest = sumOf(weights);
  let taken = 1;
  while (
    taken < weights.length &&
    worstOf(weights.slice(0, taken + 1), rest, long, short) <= worstOf(weights.slice(0, taken), rest, long, short)
  )
    taken += 1;
  return taken;
};

/**
 * Where each block stands in the map, in the order handed: as square as strips laid across the longer side of what is left can make them.
 * @param weights What each block holds, above zero, the largest first.
 * @param ratio How many times wider than tall the map is drawn, in hundredths.
 */
export const spaceMap = (weights: readonly number[], ratio: number) => {
  const boxes: SpaceBox[] = [];
  let room: SpaceBox = { left: 0, top: 0, right: SIDE, bottom: SIDE };
  while (boxes.length < weights.length) {
    const left = weights.slice(boxes.length);
    const wide = ((room.right - room.left) * ratio) / 100;
    const tall = room.bottom - room.top;
    const isAcross = wide >= tall;
    const strip = left.slice(0, stripOf(left, Math.max(wide, tall), Math.min(wide, tall)));
    const share = sideShareOf(sumOf(strip), sumOf(left));
    if (isAcross) {
      const right = placeIn(room.left, room.right, share);
      const edges = edgesOf(strip, room.top, room.bottom);
      boxes.push(...strip.map((_, at) => ({ left: room.left, right, top: edges[at] ?? 0, bottom: edges[at + 1] ?? 0 })));
      room = { ...room, left: right };
    } else {
      const bottom = placeIn(room.top, room.bottom, share);
      const edges = edgesOf(strip, room.left, room.right);
      boxes.push(...strip.map((_, at) => ({ left: edges[at] ?? 0, right: edges[at + 1] ?? 0, top: room.top, bottom })));
      room = { ...room, top: bottom };
    }
  }
  return boxes;
};
