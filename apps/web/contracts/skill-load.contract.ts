/**
 * How the Skills tab of a factory's Stats page says a skill's load rate, and its change against the window before (`loadPercentOf` and
 * `loadChangeOf`, apps/web, src/lib/skillLoad.ts). A load rate is the share of the tries offered a skill that loaded it, said as a whole
 * percent, a half rounded up; a skill offered to no try, or whose offers nothing measured, has none. The row and the panel say the change
 * from the percents they show, so a skill shown at 41% both now and before is never said to have gone down: up, down or the same is read
 * off the two whole percents, and there is none to say where either window has no rate (the round-2 boards, Skills.dc.html, 11 Dec:
 * `25%`, `down from 41% last week`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a window counted of one skill: the tries offered it (null where nothing measured the offers) and the tries that loaded it. */
export type LoadCount = { readonly offered: number | null; readonly loaded: number };

/** A load rate's change against the window before: none to say, or the two whole percents and which way it went. */
export type LoadChange =
  | { readonly kind: 'none' }
  | { readonly kind: 'up'; readonly now: number; readonly from: number }
  | { readonly kind: 'down'; readonly now: number; readonly from: number }
  | { readonly kind: 'same'; readonly now: number; readonly from: number };

/** A count of tries, whole and never below zero, well within what a double counts. */
const aCount = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000;

/** A window's counts as the api hands them. */
const aLoadCount = (count: LoadCount) => aCount(count.loaded) && (count.offered === null || aCount(count.offered));

/** Whether a window has a load rate: some try was offered the skill. */
const rated = (count: LoadCount) => count.offered !== null && count.offered > 0;

/** Whether `whole` is the nearest whole number to `share / base`, a half rounded up. */
const nearest = (whole: number, share: number, base: number) => {
  const off = 2 * (whole * base - share);
  return Number.isInteger(whole) && off > -base && off <= base;
};

/** Whether `percent` is a window's load rate as a whole percent, a half rounded up. */
const percentOf = (percent: number, count: LoadCount) => nearest(percent, 100 * count.loaded, count.offered ?? 1);

const loadPercentOfSpec = spec<(count: LoadCount) => number | null>({
  requires: ({ input: [count] }) => aLoadCount(count),
  ensures: {
    noneWhenNotOffered: {
      description: 'A skill offered to no try, or whose offers nothing measured, has no load rate; one offered has one',
      condition: ({ input: [count], output }) => (output === null) === !rated(count),
    },
    theNearestPercent: {
      description: 'A load rate is the tries that loaded it over the tries offered it, to the nearest whole percent, a half rounded up',
      condition: ({ input: [count], output }) => output === null || percentOf(output, count),
    },
  },
});

/** `loadPercentOf`'s type, which src/lib/skillLoad.ts takes. */
export type LoadPercentOf = Implementation<typeof loadPercentOfSpec>;

const loadChangeOfSpec = spec<(now: LoadCount, before: LoadCount | null) => LoadChange>({
  requires: ({ input: [now, before] }) => aLoadCount(now) && (before === null || aLoadCount(before)),
  ensures: {
    noneWithoutBothRates: {
      description: 'A change is said exactly when both windows have a load rate',
      condition: ({ input: [now, before], output }) => (output.kind === 'none') === !(rated(now) && before !== null && rated(before)),
    },
    nowIsTheRateNow: {
      description: 'The percent now is the load rate now, as the row shows it',
      condition: ({ input: [now], output }) => output.kind === 'none' || percentOf(output.now, now),
    },
    fromIsTheRateBefore: {
      description: 'The percent it went from is the load rate of the window before, as the row shows it',
      condition: ({ input: [, before], output }) => output.kind === 'none' || before === null || percentOf(output.from, before),
    },
    upWhenHigher: {
      description: 'It went up exactly when the percent now is above the percent before',
      condition: ({ output }) => output.kind === 'none' || (output.kind === 'up') === output.now > output.from,
    },
    downWhenLower: {
      description: 'It went down exactly when the percent now is below the percent before',
      condition: ({ output }) => output.kind === 'none' || (output.kind === 'down') === output.now < output.from,
    },
  },
});

/** `loadChangeOf`'s type, which src/lib/skillLoad.ts takes. */
export type LoadChangeOf = Implementation<typeof loadChangeOfSpec>;
