/**
 * What a read of one file as it was at a run's base comes to, worked out from what its place answered: pure, its laws in
 * `contracts/base-file.contract.ts`.
 */
import type { BaseFileVerdictOf } from '../../contracts/base-file.contract.ts';

/**
 * The file served, or the one reason it is not.
 * @param looked How the run's base stood as its place was asked, with what is at the path and its size where it was read.
 * @param most The most bytes a read serves.
 */
export const baseFileVerdict: BaseFileVerdictOf = (looked, most) => {
  if (looked.base === 'none') return 'no-base';
  if (looked.base === 'unheard') return 'unheard';
  if (looked.base === 'unreadable') return 'base-unreadable';
  if (looked.at === 'absent') return 'absent';
  if (looked.at !== 'file') return 'not-a-file';
  return looked.size > most ? 'too-large' : 'served';
};
