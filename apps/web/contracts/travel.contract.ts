/**
 * Whether a card that left for its run may still become that run's head (`leftStands`, `src/lib/travel.ts`), by the board's motion rule
 * (`DESIGN.md`, *Motion*). As a start takes the person to its run, the card's box in the window is kept with the run's id; the head of
 * that run, once laid out, starts from that box and settles in its own. The page that opens must come soon after the press, or the move
 * would tell of a press the person has forgotten; and since the router may draw that page twice as it settles, a head already begun may
 * begin again until its move would have ended, and never after. The page around the head asks too, of no run in particular: while a card
 * that left stands, it is drawn at once, so the head alone moves. Where the head starts from is two subtractions and two divisions of
 * measured boxes, whose rounding no law can hold: the look's browser test reads it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A box in the window, in pixels. */
export type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number };

/** A card that left for its run: the run's id, the card's box, when it left, and when a head first took it, in whole milliseconds. */
export type Left = { readonly run: string; readonly box: Box; readonly at: number; readonly takenAt: number | null };

/** How long a card that left waits for its run's page, and how long its move takes, in milliseconds. */
const WAITS = 3_000;
const TAKES = 300;

/** Whether a time is a whole count of milliseconds. */
const time = (at: number) => Number.isSafeInteger(at) && at >= 0;

const leftStandsSpec = spec<(left: Left | null, run: string | null, now: number) => boolean>({
  requires: ({ input: [left, , now] }) =>
    time(now) &&
    (left === null || (time(left.at) && left.at <= now && (left.takenAt === null || (time(left.takenAt) && left.takenAt <= now)))),
  ensures: {
    noneStandsForNone: {
      description: 'Where no card left, none stands',
      condition: ({ input: [left], output }) => left !== null || !output,
    },
    onlyForItsRun: {
      description: "A card that left stands for its own run's head, never for another's",
      condition: ({ input: [left, run], output }) => left === null || run === null || run === left.run || !output,
    },
    waitsForItsPage: {
      description: 'Until a head takes it, a card that left stands for its run, or for a page of any, for 3 s and no longer',
      condition: ({ input: [left, run, now], output }) =>
        left === null || left.takenAt !== null || (run !== null && run !== left.run) || output === now - left.at <= WAITS,
    },
    takenForItsMove: {
      description: 'Once a head has taken it, a card that left stands for the 300 ms of the move and no longer',
      condition: ({ input: [left, run, now], output }) =>
        left === null || left.takenAt === null || (run !== null && run !== left.run) || output === now - left.takenAt <= TAKES,
    },
  },
});
export type LeftStands = Implementation<typeof leftStandsSpec>;
