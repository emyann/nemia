/**
 * Where a step's budget draws its amounts on one bar (src/facts/budgetBar.ts): its cap, what it has spent, and the median and the 90th
 * percentile of what recent runs measured of it. Each row has a scale of its own, set by the largest of them (`budgetScale`), so none runs
 * off the track, whichever is the largest: a cap far under what recent runs cost is seen to be. Each is then placed on it (`amountPlace`).
 * Amounts are whole millionths of a dollar (`millionthsOf`), places whole thousandths of the track.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where the largest amount stands, in thousandths of the track: the room past it says that the track goes on. */
const MARK = 900;

/** The amounts of a row: its cap, what its step has spent, and what recent runs measured, null where nothing was. */
export type BudgetAmounts = {
  readonly cap: number;
  readonly spent: number;
  readonly measured: { readonly median: number; readonly p90: number } | null;
};

/** An amount in whole millionths, never below nothing, well within what a double counts. */
const anAmount = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000_000;

const budgetScaleSpec = spec<(amounts: BudgetAmounts) => number>({
  requires: ({ input: [{ cap, spent, measured }] }) =>
    anAmount(cap) && cap > 0 && anAmount(spent) && (measured === null || (anAmount(measured.median) && anAmount(measured.p90))),
  ensures: {
    holdsEveryAmount: {
      description: 'No amount of the row is past its scale: not the cap, the spend, the median nor the 90th percentile',
      condition: ({ input: [{ cap, spent, measured }], output }) =>
        cap <= output && spent <= output && (measured === null || (measured.median <= output && measured.p90 <= output)),
    },
    isOneOfThem: {
      description: 'The scale is one of the amounts drawn, so the largest always stands at the same place and no room is wasted',
      condition: ({ input: [{ cap, spent, measured }], output }) =>
        output === cap || output === spent || (measured !== null && (output === measured.median || output === measured.p90)),
    },
  },
});

/** `budgetScale`'s type: the amount that sets a row's scale. */
export type BudgetScale = Implementation<typeof budgetScaleSpec>;

const amountPlaceSpec = spec<(amount: number, scale: number) => number>({
  requires: ({ input: [amount, scale] }) => anAmount(amount) && anAmount(scale) && scale > 0 && amount <= scale,
  ensures: {
    inProportion: {
      description: 'An amount stands at its share of the scale, whose end is at nine tenths of the track, to the nearest thousandth',
      condition: ({ input: [amount, scale], output }) => Number.isInteger(output) && 2 * Math.abs(output * scale - MARK * amount) <= scale,
    },
  },
});

/** `amountPlace`'s type: where an amount stands on the track, in whole thousandths. */
export type AmountPlace = Implementation<typeof amountPlaceSpec>;
