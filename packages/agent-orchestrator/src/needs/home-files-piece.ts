/**
 * The pieces `nemia doctor` says of the files of a factory's home nobody owns (`unownedAmong`), one a factory, each with the command that
 * proposes their removal. No run waits for one: a file there goes on being read as it was until a person approves that proposal.
 */
import type { ReadinessPiece } from 'objects';
import { removalLine, unownedSaid } from '../factory/home/home.ts';

/**
 * The piece of each factory whose home holds files nobody owns; none for the others.
 * @param homes Each factory's name and the files of its home nobody owns, each by its path in the home.
 */
export const homeFilesPieces = (homes: readonly { readonly factory: string; readonly unowned: readonly string[] }[]) =>
  homes
    .filter((home) => home.unowned.length > 0)
    .map(({ factory, unowned }) => ({
      name: `home-files-${factory}`,
      area: 'machine',
      cost: 'server',
      state: 'met',
      message: `${factory}: ${unownedSaid(unowned)} Propose ${unowned.length === 1 ? 'its' : 'their'} removal: ${removalLine(factory, unowned)}`,
      fixes: [],
    })) satisfies ReadinessPiece[];
