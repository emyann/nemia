/**
 * What a place of the board draws of a read, by where that read stands: the one judgement of DESIGN.md, *Waits*, for a place that keeps
 * an earlier answer while the next one is read. Pure, and proved by `contracts/read-shown.contract.ts`.
 */
import type { ReadShownOf } from '../../contracts/read-shown.contract.ts';

/**
 * What a place draws of its read: that there is nothing only once the api has said so of what is asked now, and content kept from what was
 * asked before marked as being read again.
 * @param read Whether there is something to ask about, whether the read failed, and the answer held, null while none has come.
 */
export const readShown: ReadShownOf = (read) => {
  const { asked, failed, answer } = read;
  if (!asked) return 'nothing';
  if (failed) return 'trouble';
  if (answer === null) return 'reading';
  if (answer.current) return answer.content ? 'content' : 'nothing';
  return answer.content ? 'rereading' : 'reading';
};
