/** Where the look's `LimitBar` puts an amount against its limit (`limitFillOf`); proved by `contracts/limit-bar.contract.ts`. Pure. */
import type { LimitFillOf } from '../../contracts/limit-bar.contract.ts';

/** Where the limit's tick stands on the track, in whole thousandths: always here, so what is past the limit is seen running over. */
export const LIMIT_AT = 800;

/**
 * How much of the track an amount fills, in whole thousandths, the limit standing at `LIMIT_AT`, and whether it is past its limit.
 * @param value The amount in whole units of its own (millionths of a dollar, bytes), never below zero.
 * @param limit Its limit in the same unit, above zero.
 */
export const limitFillOf: LimitFillOf = (value: number, limit: number) => ({
  fill: LIMIT_AT * value >= 1000 * limit ? 1000 : Math.round((LIMIT_AT * value) / limit),
  over: value > limit,
});
