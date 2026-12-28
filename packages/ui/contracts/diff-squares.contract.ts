/**
 * How a diff's five squares are shared between what it adds and what it removes (`squaresOf`, apps/web, src/facts/diffSquares.ts), as an
 * object chip draws them beside its `+n −n` (the owner's drawing ObjectChip.dc.html, 6 Dec): each count takes its share of five,
 * rounded, every square is filled once anything changed, a count of nothing takes no square, and a count of something takes at least
 * one, so a removal beside a large addition is never hidden. The squares neither count fills are the bar's rest, drawn in the quiet
 * rung: all five where nothing changed.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How many of the five squares each tint fills: the added mark's, then the removed mark's, the rest the quiet rung. */
export type Squares = { readonly added: number; readonly removed: number };

/**
 * A diff's line count, as the chip is handed it: a whole number, never below zero, and no more than a billion, so that every product the
 * rule forms is exact in a double (a count past 2^53 over five would round).
 */
const aCount = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000;

const squaresOfSpec = spec<(added: number, removed: number) => Squares>({
  requires: ({ input: [added, removed] }) => aCount(added) && aCount(removed),
  ensures: {
    fiveAtMost: {
      description: 'Each tint fills a whole number of squares, never below zero, and the two together never more than five',
      condition: ({ output }) => aCount(output.added) && aCount(output.removed) && output.added + output.removed <= 5,
    },
    aChangeFillsTheBar: {
      description: 'Once anything was added or removed, all five squares are filled between the two tints',
      condition: ({ input: [added, removed], output }) => added + removed === 0 || output.added + output.removed === 5,
    },
    aZeroTakesNoSquare: {
      description: 'A count of nothing fills no square: nothing added fills none green, nothing removed none rose',
      condition: ({ input: [added, removed], output }) => (added > 0 || output.added === 0) && (removed > 0 || output.removed === 0),
    },
    aCountTakesASquare: {
      description: 'A count of something fills at least one square, however small it is beside the other',
      condition: ({ input: [added, removed], output }) => (added === 0 || output.added >= 1) && (removed === 0 || output.removed >= 1),
    },
    withinOneOfItsShare: {
      description: "The added squares are less than one square from the added lines' share of five (and so are the removed ones)",
      condition: ({ input: [added, removed], output }) =>
        added + removed === 0 || Math.abs(5 * added - output.added * (added + removed)) < added + removed,
    },
  },
});

/** `squaresOf`'s type, which src/facts/diffSquares.ts takes. */
export type SquaresOf = Implementation<typeof squaresOfSpec>;
