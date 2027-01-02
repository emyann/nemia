/**
 * How two maps of space stand side by side (apps/web, src/lib/spaceMap.ts, `spaceSides`), as the Storage page draws the store and what is
 * beside it: on one scale, so a block of either is as large as what it holds against a block of the other. Each takes its share of the
 * width, at the whole height. One that would be too narrow to read keeps a quarter of the width, and is as much shorter as the scale asks.
 *
 * A place is a whole number of ten-thousandths of a side, and a weight a whole number in a unit of the caller's own (kibibytes).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A whole side, across or down, in the steps a place is counted in. */
const SIDE = 10_000;

/** The least a map takes of the width: a quarter. */
const LEAST = 2_500;

/** What a map takes of the room both stand in: of its width, and of its height. */
export type SpaceSide = { readonly across: number; readonly down: number };

/** Whether `steps` is the whole number nearest to `part` of `whole` of a side, a half rounded up: one number alone is. */
const nearest = (steps: number, part: number, whole: number) => {
  const off = 2 * (steps * whole - SIDE * part);
  return Number.isInteger(steps) && off > -whole && off <= whole;
};

/** What a map weighs: something, and 50 TB in kibibytes at most, which keeps every share exact. */
const aWeight = (n: number) => Number.isInteger(n) && n > 0 && n <= 50_000_000_000;

/** Whether `light` is under a quarter of both, so its share of the width is under the least. */
const isSlight = (light: number, heavy: number) => 3 * light < heavy;

/** Whether the slight map `side` keeps the least width and the scale of the other, which is three times as wide and whole. */
const keepsTheScale = (side: SpaceSide, light: number, heavy: number) => side.across === LEAST && nearest(side.down, 3 * light, heavy);

const spaceSidesSpec = spec<(first: number, second: number) => { readonly first: SpaceSide; readonly second: SpaceSide }>({
  requires: ({ input: [first, second] }) => aWeight(first) && aWeight(second),
  ensures: {
    theWidthIsShared: {
      description: 'The two maps take the whole width between them, and neither less than a quarter of it',
      condition: ({ output: { first, second } }) =>
        first.across + second.across === SIDE && first.across >= LEAST && second.across >= LEAST,
    },
    insideTheRoom: {
      description: 'No map is taller than the room they stand in',
      condition: ({ output: { first, second } }) => first.down >= 0 && first.down <= SIDE && second.down >= 0 && second.down <= SIDE,
    },
    sharesByWeight: {
      description: 'Two maps of a quarter or more each have the whole height, and the width their weights share',
      condition: ({ input: [first, second], output }) =>
        isSlight(first, second) ||
        isSlight(second, first) ||
        (output.first.down === SIDE && output.second.down === SIDE && nearest(output.first.across, first, first + second)),
    },
    aSlightOneIsShorter: {
      description:
        'A map under a quarter of both is a quarter wide and as short as the scale of the other asks, which has the whole height',
      condition: ({ input: [first, second], output }) =>
        (!isSlight(first, second) || (keepsTheScale(output.first, first, second) && output.second.down === SIDE)) &&
        (!isSlight(second, first) || (keepsTheScale(output.second, second, first) && output.first.down === SIDE)),
    },
  },
});

/** `spaceSides`'s type, which src/lib/spaceMap.ts takes. */
export type SpaceSides = Implementation<typeof spaceSidesSpec>;
