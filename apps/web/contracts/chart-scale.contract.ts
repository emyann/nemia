/**
 * Where the look's charts put a figure (`shareOf`, `spanOf` and `sparkPoint`, apps/web, src/lib/chart.ts), as the Stats boards of round 2
 * draw them (Steps.dc.html, Checks.dc.html, Dashboard.dc.html, 11 Dec): a rule's fill is its value's share of its axis, never past the
 * track's end, in whole thousandths of the track (a figure is handed in whole units of its own, cents or milliseconds, so the share
 * is exact); a range bar runs from the median to the slowest tenth on a fixed axis, never shorter than the median, its open end saying a
 * time past the axis; and a sparkline's two weeks are one line in two inks, the window before in grey and the window now in ink, the ink
 * starting on the last grey day so the two meet.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The whole track, in the thousandths a share is counted in. */
const WHOLE = 1000;

/**
 * A range bar's two ends as shares of its axis, in thousandths, and whether a time runs past the axis's end, which draws the bar open
 * there.
 */
export type Span = { readonly from: number; readonly to: number; readonly past: boolean };

/**
 * One day of a sparkline as its two series hold it: its figure in the grey line of the window before, in the ink line of the window
 * now, or `null` where that line does not pass.
 */
export type SparkPoint = { readonly before: number | null; readonly now: number | null };

/** A figure a chart is handed: a count, a cost or a time in whole units of its own, never below zero, well within what a double counts. */
const aFigure = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000_000;

/** An axis a chart is drawn on: a length of whole units above zero. */
const anAxis = (n: number) => aFigure(n) && n > 0;

/** Whether a share, in thousandths, is the one nearest to a value's place on its axis, a half rounded up. */
const nearShare = (share: number, value: number, axis: number) => {
  const off = 2 * (share * axis - WHOLE * value);
  return off > -axis && off <= axis;
};

/** A day's place on a sparkline, or how many days the window before holds: a whole number, never below zero. */
const aDay = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000;

const shareOfSpec = spec<(value: number, axis: number) => number>({
  requires: ({ input: [value, axis] }) => aFigure(value) && anAxis(axis),
  ensures: {
    onTheTrack: {
      description: "A rule's fill is never below nothing nor past the track's end",
      condition: ({ output }) => output >= 0 && output <= WHOLE,
    },
    inWholeThousandths: {
      description: 'A rule fills a whole number of thousandths of the track',
      condition: ({ output }) => Number.isInteger(output),
    },
    fullAtTheAxis: {
      description: 'A value at or past the end of the axis fills the whole track',
      condition: ({ input: [value, axis], output }) => value < axis || output === WHOLE,
    },
    inProportionWithin: {
      description: 'A value inside the axis fills its share of the track, to the nearest thousandth',
      condition: ({ input: [value, axis], output }) => value > axis || nearShare(output, value, axis),
    },
  },
});

/** `shareOf`'s type, which src/lib/chart.ts takes. */
export type ShareOf = Implementation<typeof shareOfSpec>;

const spanOfSpec = spec<(median: number, slowest: number, axis: number) => Span>({
  requires: ({ input: [median, slowest, axis] }) => aFigure(median) && aFigure(slowest) && anAxis(axis),
  ensures: {
    onTheAxis: {
      description: 'The bar starts no earlier than the axis and ends no later than its end, its median never past its slowest end',
      condition: ({ output }) => output.from >= 0 && output.from <= output.to && output.to <= WHOLE,
    },
    medianAtItsShare: {
      description: 'A median inside the axis is drawn at its share of it, and one past it at the end',
      condition: ({ input: [median, , axis], output }) => median > axis || nearShare(output.from, median, axis),
    },
    slowestAtItsShare: {
      description: 'A slowest tenth inside the axis and no faster than the median ends the whisker at its share of the axis',
      condition: ({ input: [median, slowest, axis], output }) => slowest > axis || slowest < median || nearShare(output.to, slowest, axis),
    },
    medianPastTheEnd: {
      description: "A median past the axis's end is drawn at the end",
      condition: ({ input: [median, , axis], output }) => median <= axis || output.from === WHOLE,
    },
    noWhiskerWhenFaster: {
      description: 'A slowest tenth faster than the median draws no whisker: the bar ends at the median',
      condition: ({ input: [median, slowest], output }) => slowest >= median || output.to === output.from,
    },
    pastExactlyBeyondTheAxis: {
      description: 'The bar is open at its end exactly when the median or the slowest tenth runs past the axis',
      condition: ({ input: [median, slowest, axis], output }) => output.past === (median > axis || slowest > axis),
    },
    pastReachesTheEnd: {
      description: 'A bar open at its end reaches the end of the axis',
      condition: ({ output }) => !output.past || output.to === WHOLE,
    },
  },
});

/** `spanOf`'s type, which src/lib/chart.ts takes. */
export type SpanOf = Implementation<typeof spanOfSpec>;

const sparkPointSpec = spec<(value: number | null, day: number, split: number) => SparkPoint>({
  requires: ({ input: [value, day, split] }) => (value === null || aFigure(value)) && aDay(day) && aDay(split),
  ensures: {
    greyUpToTheSeam: {
      description: 'A day of the window before is on the grey line, and a day of the window now is not',
      condition: ({ input: [value, day, split], output }) => output.before === (day < split ? value : null),
    },
    inkFromTheSeam: {
      description: 'A day of the window now is on the ink line, and so is the last day before, where the ink line starts from the grey',
      condition: ({ input: [value, day, split], output }) => day + 1 < split || output.now === value,
    },
    noInkEarlier: {
      description: 'A day before the last day of the window before is on no ink line',
      condition: ({ input: [, day, split], output }) => day + 1 >= split || output.now === null,
    },
  },
});

/** `sparkPoint`'s type, which src/lib/chart.ts takes. */
export type SparkPointOf = Implementation<typeof sparkPointSpec>;
