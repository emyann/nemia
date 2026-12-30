/** Where a step's budget draws its amounts on one bar (`parts/BudgetBar.tsx`); proved by `contracts/budget-bar.contract.ts`. Pure. */
import type { AmountPlace, BudgetScale } from '../../contracts/budget-bar.contract.ts';

export type { BudgetAmounts } from '../../contracts/budget-bar.contract.ts';

/** Where the largest amount stands, in whole thousandths of the track. */
const SCALE_AT = 900;

/**
 * The amount that sets a row's scale: the largest of those drawn.
 * @param amounts The row's cap, spend and measured figures, in whole millionths of a dollar.
 * @public tsverify proves it through this export.
 */
export const budgetScale: BudgetScale = (amounts) => {
  const { cap, spent, measured } = amounts;
  const own = Math.max(cap, spent);
  return measured === null ? own : Math.max(own, measured.median, measured.p90);
};

/**
 * Where an amount stands on the track, in whole thousandths, the scale's end at nine tenths.
 * @param amount The amount, no more than the scale.
 * @param scale The row's scale (`budgetScale`), above zero.
 * @public tsverify proves it through this export.
 */
export const amountPlace: AmountPlace = (amount, scale) => Math.round((SCALE_AT * amount) / scale);
