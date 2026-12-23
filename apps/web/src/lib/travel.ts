/**
 * How a card that left for its run becomes that run's head: whether it still may (`leftStands`, proved by `contracts/travel.contract.ts`)
 * and where the head starts from (`startOf`, read by the look's browser test, since its rounding has no law). The look's `Travelled` asks
 * both.
 */
import type { Box, LeftStands } from '../../contracts/travel.contract.ts';

export type { Left } from '../../contracts/travel.contract.ts';

/** How long a card that left waits for its run's page, and how long its move takes, in milliseconds. */
const WAITS = 3_000;
export const TRAVEL_MS = 300;

/**
 * Whether the card that left may still become a head: its own run's, within three seconds, or while its move plays once taken.
 * @param left The card that left, or null where none did.
 * @param run The run whose head asks, or null for the page around it.
 * @param now The time, in whole milliseconds of the clock `left` was written by.
 */
export const leftStands: LeftStands = (left, run, now) => {
  if (left === null || (run !== null && run !== left.run)) return false;
  return left.takenAt === null ? now - left.at <= WAITS : now - left.takenAt <= TRAVEL_MS;
};

/**
 * Where the head is drawn from, as offsets and scales about its top left corner that lay it on the card's box.
 * @param from The card's box in the window.
 * @param to The head's own box in the window.
 */
export const startOf = (from: Box, to: Box) => ({
  x: from.left - to.left,
  y: from.top - to.top,
  sx: from.width / to.width,
  sy: from.height / to.height,
});
