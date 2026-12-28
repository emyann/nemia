/**
 * How a ranked value is placed on its scale and drawn on the ladder (`levelOf` and `rungOf`, apps/web, src/facts/rank.ts), as the owner
 * chose it on 24 December (12-Both.dc.html, side A): a rank is drawn by fill, never by a hue, on four rungs, filled, tonal, outlined and
 * dashed, where more ink is more of what the scale names. The highest level is always filled and the lowest always dashed, so a scale of
 * three skips the outlined rung and one of two takes the two ends. A word its scale does not list has no level: it is unknown, never the
 * lowest.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A rung of the ladder, from the most ink to the least. */
export type Rung = 'filled' | 'tonal' | 'outlined' | 'dashed';

/** How many levels a scale on the ladder has: a longer one is drawn as pips. */
export type RungScale = 2 | 3 | 4;

/** A value's place on its scale: its level, 1 the lowest, of so many. */
export type Level = { readonly level: number; readonly of: number };

/** A word of a scale and its rank, 1 the lowest; two names of one level share a rank. */
export type ScaleWord = { readonly word: string; readonly rank: number };

/** A place on a scale: a whole number from 1. */
const aRank = (n: number) => Number.isInteger(n) && n >= 1 && n <= 1000;

const rungOfSpec = spec<(level: number, of: RungScale) => Rung>({
  requires: ({ input: [level, of] }) => aRank(level) && level <= of,
  ensures: {
    filledIsTheHighest: {
      description: 'The filled rung is the highest level of a scale, and no other',
      condition: ({ input: [level, of], output }) => (output === 'filled') === (level === of),
    },
    dashedIsTheLowest: {
      description: 'The dashed rung is the lowest level of a scale, and no other',
      condition: ({ input: [level], output }) => (output === 'dashed') === (level === 1),
    },
    outlinedNeedsFourLevels: {
      description: 'The outlined rung is the second level of a scale of four, and a shorter scale skips it',
      condition: ({ input: [level, of], output }) => (output === 'outlined') === (of === 4 && level === 2),
    },
  },
});

/** `rungOf`'s type, which src/facts/rank.ts takes. */
export type RungOf = Implementation<typeof rungOfSpec>;

const highestOfSpec = spec<(scale: readonly ScaleWord[], from: number) => number>({
  requires: ({ input: [scale, from] }) => aRank(from) && scale.every((one) => aRank(one.rank)),
  ensures: {
    noneHigher: {
      description: 'No word of the scale ranks above the highest rank',
      condition: ({ input: [scale], output }) => scale.every((one) => one.rank <= output),
    },
    oneOfThem: {
      description: "The highest rank is a word's own, or the one it was counted from",
      condition: ({ input: [scale, from], output }) => output === from || scale.some((one) => one.rank === output),
    },
    notUnderTheStart: {
      description: 'The highest rank is never below the one it was counted from',
      condition: ({ input: [, from], output }) => output >= from,
    },
  },
});

/** `highestOf`'s type, which src/facts/rank.ts takes: `levelOf` counts its scale's length with it. */
export type HighestOf = Implementation<typeof highestOfSpec>;

const levelOfSpec = spec<(scale: readonly ScaleWord[], word: string) => Level | null>({
  requires: ({ input: [scale] }) =>
    scale.every((one) => aRank(one.rank)) && scale.every((one, i) => scale.every((other, j) => i === j || one.word !== other.word)),
  ensures: {
    aLevelExactlyWhenListed: {
      description: 'A word has a level exactly when its scale lists it: an unknown word is never drawn as the lowest',
      condition: ({ input: [scale, word], output }) => (output !== null) === scale.some((one) => one.word === word),
    },
    atItsOwnRank: {
      description: "A listed word's level is the rank its scale gives it",
      condition: ({ input: [scale, word], output }) =>
        output === null || scale.every((one) => one.word !== word || one.rank === output.level),
    },
    ofTheHighestRank: {
      description: 'The scale is as long as its highest rank, however many names it lists',
      condition: ({ input: [scale], output }) =>
        output === null || (scale.every((one) => one.rank <= output.of) && scale.some((one) => one.rank === output.of)),
    },
  },
});

/** `levelOf`'s type, which src/facts/rank.ts takes. */
export type LevelOf = Implementation<typeof levelOfSpec>;
