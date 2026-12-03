/**
 * The letters a factory's mark draws, from its name and the names it is shown among (`markLetters`, proved by
 * `contracts/factory-mark.contract.ts`). Pure.
 */
import type { MarkLetters } from '../../contracts/factory-mark.contract.ts';

/**
 * The letters of a factory's mark: its name's first character, or its first two where another name among `among` begins with the same
 * character. The name's own case is kept: the mark sets them in capitals by its style.
 *
 * @param name the factory's name
 * @param among the names of the factories shown beside it, itself included or not
 */
export const markLetters: MarkLetters = (name, among) =>
  name.slice(0, among.some((other) => other !== name && other.charAt(0) === name.charAt(0)) ? 2 : 1);
