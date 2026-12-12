/**
 * Where the look's charts put a figure (`shareOf`, `spanOf` and `sparkPoint`); proved by `contracts/chart-scale.contract.ts`. Pure.
 */
import type { ShareOf, SparkPointOf, SpanOf } from '../../contracts/chart-scale.contract.ts';

/**
 * A rule's fill as a share of its track, in whole thousandths: the value over the axis rounded, and the whole track (1000)
 * from the axis's end on.
 * @public tsverify proves it through this export.
 * @param value The figure in whole units of its own (cents, milliseconds), never below zero.
 * @param axis The length the track stands for, above zero.
 */
export const shareOf: ShareOf = (value: number, axis: number) => (value >= axis ? 1000 : Math.round((1000 * value) / axis));

/**
 * A range bar's two ends as shares of its axis, in whole thousandths: the median, and the slowest tenth, which ends the
 * whisker at the median where it is
 * faster and at the axis's end, open, where either runs past the axis.
 * @public tsverify proves it through this export.
 * @param median The median, never below zero.
 * @param slowest The time of the slowest tenth, never below zero.
 * @param axis The length the bar stands for, above zero.
 */
export const spanOf: SpanOf = (median: number, slowest: number, axis: number) => {
  const from = shareOf(median, axis);
  const past = median > axis || slowest > axis;
  if (past) return { from, to: 1000, past };
  return { from, to: slowest < median ? from : Math.max(from, shareOf(slowest, axis)), past };
};

/**
 * One day of a sparkline on its two lines: the grey line of the window before holds the days before the seam, the ink line the days from
 * the last grey day on, so the two meet.
 * @public tsverify proves it through this export.
 * @param value The day's figure, or `null` for a day not counted.
 * @param day The day's place across both windows, from zero.
 * @param split How many days the window before holds.
 */
export const sparkPoint: SparkPointOf = (value: number | null, day: number, split: number) => ({
  before: day < split ? value : null,
  now: day + 1 < split ? null : value,
});
