/**
 * How a ranked value is placed on its scale and drawn: `levelOf` and `rungOf`, proved by `contracts/rank.contract.ts`, and the table of
 * the scales that are fixed. A rank is drawn by fill, never by a hue, and more ink is more of what the scale names (`DESIGN.md`, *A
 * rank*). Pure.
 */
import { CATALOG_TRUSTS } from 'objects';
import type { HighestOf, LevelOf, RungOf, RungScale, ScaleWord } from '../../contracts/rank.contract.ts';

export type { Level, Rung, RungScale, ScaleWord } from '../../contracts/rank.contract.ts';

/**
 * The highest rank of a scale, counted from `from`.
 * @public tsverify proves it through this export.
 * @param scale The scale's words, each with its rank.
 * @param from A rank it is never below.
 */
export const highestOf: HighestOf = (scale: readonly ScaleWord[], from: number) => {
  let most = from;
  for (const one of scale) if (one.rank > most) most = one.rank;
  return most;
};

/**
 * A word's place on its scale: its rank, of the highest rank the scale lists; null for a word the scale does not list, which is unknown
 * and never the lowest.
 * @param scale The scale's words, each with its rank.
 * @param word The word asked about.
 */
export const levelOf: LevelOf = (scale: readonly ScaleWord[], word: string) => {
  const found = scale.find((one) => one.word === word);
  if (found === undefined) return null;
  return { level: found.rank, of: highestOf(scale, found.rank) };
};

/**
 * The rung of the ladder a level is drawn on: the highest filled, the lowest dashed, and between them tonal, with the outlined rung for
 * the second level of four alone.
 * @param level The level, 1 the lowest.
 * @param of How many levels its scale has.
 */
export const rungOf: RungOf = (level: number, of: RungScale) => {
  if (level === of) return 'filled';
  if (level === 1) return 'dashed';
  return of === 4 && level === 2 ? 'outlined' : 'tonal';
};

/**
 * The scales whose levels are fixed, each with its words from the most of what it names to the least: more ink is more of it, never safer
 * or better. Trust: how far a catalog is vouched for. Access: how much a factory's access rules hold back (Enforce over Watch). Folder:
 * how much a run may do in a folder (worked on over read only).
 */
const FIXED = { trust: CATALOG_TRUSTS, access: ['refuse', 'record'], folder: ['rw', 'ro'] } as const;

/** One of the scales whose levels are fixed. */
type FixedScale = keyof typeof FIXED;

/**
 * A word's place on a scale whose levels are fixed, for a tag or a tile drawn on the ladder.
 * @param scale The scale: trust, access or folder.
 * @param word One of its words.
 */
export const rankOn = <S extends FixedScale>(scale: S, word: (typeof FIXED)[S][number]) => {
  const words: readonly string[] = FIXED[scale];
  return { level: words.length - words.indexOf(word), of: FIXED[scale].length };
};
