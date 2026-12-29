/**
 * What a box that holds more sideways than it shows decides, for the part that draws its arrows (`parts/SideScroll.tsx`), proved by
 * `contracts/side-scroll.contract.ts`. Every length is in whole pixels.
 */
import type { SideFits, SidePlaceOf, SideStandsOf, SideTo } from '../../contracts/side-scroll.contract.ts';

export type { SideItem, SideView, SideWay } from '../../contracts/side-scroll.contract.ts';

/** What rounding leaves between two lengths that are the same, in pixels. */
const SLACK = 1;

/** What stays in view across a press, in pixels. */
const KEPT = 48;

/**
 * Whether a box scrolls, and whether more lies before and after what it shows.
 * @param at The box: how far it is scrolled, how wide it is and how wide what it holds is.
 * @public
 */
export const sideStands: SideStandsOf = (at) => {
  const end = at.whole - at.room;
  const scrolls = end > SLACK;
  return { scrolls, before: scrolls && at.left > 0, after: scrolls && end - at.left > SLACK };
};

/**
 * Where an item stands against what its box shows.
 * @param at The box.
 * @param item Where the item starts and ends across what the box holds.
 * @public
 */
export const sidePlace: SidePlaceOf = (at, item) => {
  const before = item.from < at.left - SLACK;
  const after = item.to > at.left + at.room + SLACK;
  if (before && after) return 'across';
  if (before) return 'before';
  return after ? 'after' : 'shown';
};

/**
 * How far a box is scrolled once an arrow is pressed: to the item it brings, where the box can show it whole, else by the room less what
 * stays in view, and never past an end.
 * @param at The box.
 * @param way Which way the arrow leads.
 * @param item The nearest item past the edge the arrow leads over, or null for a box that marks none.
 * @public
 */
export const sideTo: SideTo = (at, way, item) => {
  const end = at.whole - at.room;
  const step = at.room >= 2 * KEPT ? at.room - KEPT : at.room;
  if (way === 'after') return Math.min(end, item !== null && item.to - item.from <= at.room ? item.from : at.left + step);
  return Math.max(0, item !== null && item.to - item.from <= at.room ? item.to - at.room : at.left - step);
};

/**
 * Whether what shares one line with its arrows does without them: it hides no more than the empty room at its end.
 * @param line How wide the line is with no arrow drawn.
 * @param whole How wide what the box holds is.
 * @param spare The empty room at the end of what the box holds.
 * @public
 */
export const sideFits: SideFits = (line, whole, spare) => whole - line <= spare;
