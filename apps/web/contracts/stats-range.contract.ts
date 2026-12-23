/**
 * The range a factory's Stats page reads, which range an answer's days are of, and how a number card says its change against the window
 * before (`utcDayOf`, `statsRangeOf`, `rangeOfDays` and `changeOf`, apps/web, src/lib/stats.ts). The range is UTC days, the last 7, 14 or
 * 30 of them, today included, as `GET /api/stats` counts them (`from` and `to`, both ends included; the api works out the window before,
 * of the same length, itself). A day is a whole number of days since the Unix epoch in UTC, so the page's range never moves with the
 * browser's time zone. A change is a whole percent of the figure before, or, from twice the figure before, how many times it is, to a
 * tenth (the round-2 boards, Dashboard.dc.html, 11 Dec: `-48%`, `+22%`, `×2.2`); a card with nothing before to compare says no change. A
 * caller hands whole figures in a unit of its own (a count, cents, milliseconds), so a share is exact.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The page's range, in days: a week, two weeks or a month. */
export type StatsRange = 7 | 14 | 30;

/** The first and last day of a range, both included, each a whole number of UTC days since the Unix epoch. */
export type DaySpan = { readonly from: number; readonly to: number };

/** How a number card says its change: none, a whole percent up or down, or how many times the figure before, in tenths. */
export type Change =
  | { readonly kind: 'none' }
  | { readonly kind: 'percent'; readonly percent: number }
  | { readonly kind: 'times'; readonly tenths: number };

/** The milliseconds of one UTC day. */
const DAY_MS = 86_400_000;

/** An instant the board reads off its clock, in whole milliseconds since the Unix epoch, from then to well past this century. */
const anInstant = (ms: number) => Number.isInteger(ms) && ms >= 0 && ms <= 10_000_000_000_000;

/** A UTC day, a whole number of days since the Unix epoch, within the instants above. */
const aDay = (day: number) => Number.isInteger(day) && day >= 0 && day <= 120_000;

/** A figure a card is handed: a count, cents or milliseconds, whole and never below zero, well within what a double counts. */
const aFigure = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000_000;

/** Whether `whole` is the nearest whole number to `share / base`, a half rounded up. */
const nearest = (whole: number, share: number, base: number) => {
  const off = 2 * (whole * base - share);
  return off > -base && off <= base;
};

/** Whether a card has a figure now and one before that is above zero, the only case a change can be said of. */
const comparable = (now: number | null, before: number | null) => now !== null && before !== null && before > 0;

const utcDayOfSpec = spec<(ms: number) => number>({
  requires: ({ input: [ms] }) => anInstant(ms),
  ensures: {
    theDayHoldingTheInstant: {
      description: 'An instant falls on the UTC day that starts at or before it and ends after it',
      condition: ({ input: [ms], output }) => Number.isInteger(output) && output * DAY_MS <= ms && ms < (output + 1) * DAY_MS,
    },
  },
});

/** `utcDayOf`'s type, which src/lib/stats.ts takes. */
export type UtcDayOf = Implementation<typeof utcDayOfSpec>;

const statsRangeOfSpec = spec<(today: number, range: StatsRange) => DaySpan>({
  requires: ({ input: [today, range] }) => aDay(today) && today >= range && (range === 7 || range === 14 || range === 30),
  ensures: {
    endsToday: {
      description: 'The range ends today: today is counted',
      condition: ({ input: [today], output }) => output.to === today,
    },
    asLongAsAsked: {
      description: 'The range holds exactly the days asked, both ends included',
      condition: ({ input: [, range], output }) => output.to - output.from + 1 === range,
    },
  },
});

/** `statsRangeOf`'s type, which src/lib/stats.ts takes. */
export type StatsRangeOf = Implementation<typeof statsRangeOfSpec>;

const rangeOfDaysSpec = spec<(days: DaySpan) => StatsRange | null>({
  requires: ({ input: [days] }) => aDay(days.from) && aDay(days.to) && days.from <= days.to,
  ensures: {
    theRangeItsDaysMake: {
      description: 'An answer is of the range that has as many days as it holds, both ends included',
      condition: ({ input: [days], output }) => output === null || output === days.to - days.from + 1,
    },
    noneOnlyForOtherDays: {
      description: 'It is of no range of the page exactly when it holds neither 7, 14 nor 30 days',
      condition: ({ input: [days], output }) => (output === null) === ![7, 14, 30].some((range) => range === days.to - days.from + 1),
    },
  },
});

/** `rangeOfDays`'s type, which src/lib/stats.ts takes. */
export type RangeOfDays = Implementation<typeof rangeOfDaysSpec>;

const changeOfSpec = spec<(now: number | null, before: number | null) => Change>({
  requires: ({ input: [now, before] }) => (now === null || aFigure(now)) && (before === null || aFigure(before)),
  ensures: {
    noneWithoutABase: {
      description: 'A card with no figure now, or none or nothing before, says no change',
      condition: ({ input: [now, before], output }) => comparable(now, before) || output.kind === 'none',
    },
    timesFromDouble: {
      description: 'A figure at least twice the one before is said as how many times it is',
      condition: ({ input: [now, before], output }) =>
        !comparable(now, before) || (output.kind === 'times') === (now ?? 0) >= 2 * (before ?? 0),
    },
    percentBelowDouble: {
      description: 'A figure under twice the one before is said as a percent up or down',
      condition: ({ input: [now, before], output }) =>
        !comparable(now, before) || (output.kind === 'percent') === (now ?? 0) < 2 * (before ?? 0),
    },
    theNearestPercent: {
      description: 'A percent is the change over the figure before, to the nearest whole percent, a half rounded up',
      condition: ({ input: [now, before], output }) =>
        output.kind !== 'percent' || nearest(output.percent, 100 * ((now ?? 0) - (before ?? 0)), before ?? 1),
    },
    theNearestTenth: {
      description: 'How many times is the figure over the one before, to the nearest tenth, a half rounded up',
      condition: ({ input: [now, before], output }) => output.kind !== 'times' || nearest(output.tenths, 10 * (now ?? 0), before ?? 1),
    },
  },
});

/** `changeOf`'s type, which src/lib/stats.ts takes. */
export type ChangeOf = Implementation<typeof changeOfSpec>;
