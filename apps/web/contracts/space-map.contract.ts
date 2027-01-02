/**
 * Where a map of space puts its blocks (apps/web, src/lib/spaceMap.ts), as the Storage page draws the store: one block a part, each as
 * large as what it holds, no two of them over one another and no room left between them. The map is filled strip by strip. Every edge
 * in it, a strip's in what is left of the map or a block's in its strip, is the share of what comes before it (`sideShareOf`) placed in
 * that span (`placeIn`), both proved here: one block's end and the next one's start are the same share, so the same place. Which blocks
 * go in which strip follows a loop the verifier leaves bounded, so what holds of the whole map (`spaceMapTestedSpec`) is held by a test.
 *
 * A place is a whole number of ten-thousandths of the map's side, and a weight a whole number in a unit of the caller's own (kibibytes),
 * so a share is exact.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The whole side of the map, in the steps a place is counted in. */
const SIDE = 10_000;

/** Where a block stands in the map, by its four edges. */
export type SpaceBox = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };

/** A place on a side of the map. */
const aPlace = (n: number) => Number.isInteger(n) && n >= 0 && n <= SIDE;

/** What blocks weigh, together or before one of them: 100 TB in kibibytes at most, which keeps every share exact. */
const aWeight = (n: number) => Number.isInteger(n) && n >= 0 && n <= 100_000_000_000;

/** Whether `steps` is the whole number nearest to `part` of `whole` of `length`, a half rounded up: one number alone is. */
const nearest = (steps: number, length: number, part: number, whole: number) => {
  const off = 2 * (steps * whole - length * part);
  return off > -whole && off <= whole;
};

const sideShareOfSpec = spec<(weight: number, total: number) => number>({
  requires: ({ input: [weight, total] }) => aWeight(weight) && aWeight(total) && total > 0 && weight <= total,
  ensures: {
    onTheSide: {
      description: 'A share is a place on the side: a whole step, never before its start nor past its end',
      condition: ({ output }) => aPlace(output),
    },
    inProportion: {
      description: 'A weight has its share of the side, to the nearest step',
      condition: ({ input: [weight, total], output }) => nearest(output, SIDE, weight, total),
    },
  },
});

/** `sideShareOf`'s type, which src/lib/spaceMap.ts takes. */
export type SideShareOf = Implementation<typeof sideShareOfSpec>;

const placeInSpec = spec<(from: number, to: number, share: number) => number>({
  requires: ({ input: [from, to, share] }) => aPlace(from) && aPlace(to) && from <= to && aPlace(share),
  ensures: {
    insideItsSpan: {
      description: 'An edge never falls outside the span it cuts, so a block never leaves its strip nor a strip the map',
      condition: ({ input: [from, to], output }) => from <= output && output <= to,
    },
    startsAtItsStart: {
      description: 'With nothing before it, an edge is at the start of its span: no room is left before the first block',
      condition: ({ input: [from, , share], output }) => share !== 0 || output === from,
    },
    endsAtItsEnd: {
      description: 'With everything before it, an edge is at the end of its span: no room is left after the last block',
      condition: ({ input: [, to, share], output }) => share !== SIDE || output === to,
    },
    inProportion: {
      description: 'An edge stands at its share of the span, to the nearest step',
      condition: ({ input: [from, to, share], output }) => nearest(output - from, to - from, share, SIDE),
    },
  },
});

/** `placeIn`'s type, which src/lib/spaceMap.ts takes. */
export type PlaceIn = Implementation<typeof placeInSpec>;

/** How much room a block takes. */
const areaOf = (box: SpaceBox) => (box.right - box.left) * (box.bottom - box.top);

/** How far a block's room may be from its share, for the rounding of its edges: a thousandth of the map's room. */
const ROUNDED = (SIDE * SIDE) / 1000;

/** Whether two blocks share any room. */
const over = (a: SpaceBox, b: SpaceBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * The laws of `spaceMap`, the whole layout: no function takes an `Implementation` of them, and apps/web/test/space-map.test.ts holds each
 * on the real function. `ratio` is how many times wider than tall the map is drawn, in hundredths.
 */
export const spaceMapTestedSpec = spec<(weights: readonly number[], ratio: number) => SpaceBox[]>({
  /** The caller hands the largest first, leaves out what weighs nothing, and draws a map neither a line nor a column. */
  requires: ({ input: [weights, ratio] }) =>
    weights.every((weight, at) => aWeight(weight) && weight > 0 && weights.every((next, later) => later <= at || next <= weight)) &&
    aWeight(weights.reduce((sum, weight) => sum + weight, 0)) &&
    Number.isInteger(ratio) &&
    ratio >= 50 &&
    ratio <= 400,
  ensures: {
    aBlockEach: {
      description: 'Every part has one block, in the order they were handed; with no part there is no block',
      condition: ({ input: [weights], output }) => output.length === weights.length,
    },
    insideTheMap: {
      description: 'No block reaches past the map',
      condition: ({ output }) =>
        output.every(
          (box) =>
            aPlace(box.left) &&
            aPlace(box.top) &&
            aPlace(box.right) &&
            aPlace(box.bottom) &&
            box.left <= box.right &&
            box.top <= box.bottom,
        ),
    },
    noneOverAnother: {
      description: 'No block covers any of another',
      condition: ({ output }) => output.every((box, at) => output.every((other, next) => next <= at || !over(box, other))),
    },
    noRoomLeft: {
      description: 'The blocks fill the map whole: an empty place would read as free space',
      condition: ({ input: [weights], output }) =>
        weights.length === 0 || output.reduce((sum, box) => sum + areaOf(box), 0) === SIDE * SIDE,
    },
    asLargeAsItHolds: {
      description: 'A block takes its share of the map, but for the rounding of its edges',
      condition: ({ input: [weights], output }) => {
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        return output.every((box, at) => Math.abs(areaOf(box) - (SIDE * SIDE * (weights[at] ?? 0)) / total) <= ROUNDED);
      },
    },
  },
});
