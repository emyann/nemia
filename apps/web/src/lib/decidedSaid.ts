/**
 * Whose decision an answer given on the board is said to be (`decidedSaid`, proved by `contracts/decided-said.contract.ts`), and the
 * name a person types for somebody else, as the api takes one (`userTyped`). Pure.
 */
import { USER_NAME } from 'objects';
import type { DecidedSaidOf } from '../../contracts/decided-said.contract.ts';

/**
 * What an answer says of whose decision it was; null where the press waits for a name.
 * @param whose Whose the person has it chosen to be: their own, or somebody else's.
 * @param user The name they typed of who decided, null where it does not read.
 */
export const decidedSaid: DecidedSaidOf = (whose, user) =>
  whose === 'mine' ? { how: 'own' } : user === null ? null : { how: 'relayed', of: user };

/**
 * The user a person named, null where what they typed is empty or not written as a user's name.
 * @param typed What they typed.
 */
export const userTyped = (typed: string) => {
  const name = typed.trim();
  return USER_NAME.test(name) ? name : null;
};
