/**
 * One wait condition's line (`waitLineOf`, proved by apps/web/contracts/wait-line.contract.ts) and a reason code made readable.
 */
import type { WaitLineOf } from '../../contracts/wait-line.contract.ts';

/**
 * A condition's line: its name, its word, and the writer's reason code and whole message where it wrote them.
 * @param name The condition's name, as the wait node's `waitsFor:` names it.
 * @param condition The served condition read for the try, or null where the step is not filed yet.
 */
export const waitLineOf: WaitLineOf = (name, condition) => {
  if (condition === null) return { name, word: null, reason: null, message: null };
  if (condition.status === null) return { name, word: 'pending', reason: null, message: null };
  return {
    name,
    word: condition.status === 'True' ? 'passed' : condition.status === 'False' ? 'failed' : 'unknown',
    reason: condition.reason,
    message: condition.message === null || condition.message.length === 0 ? null : condition.message,
  };
};

/**
 * A writer's reason code as lower-case words: split before a capital that follows a lower-case letter or a digit, and before the last
 * capital of a run of capitals that a lower-case letter follows. No contract proves it: the verifier does not read `replace` or
 * `toLowerCase` (tsverify, docs/reads.md), so the rows of test/wait-line.test.ts hold it.
 * @param code The writer's reason code, whatever the store carries.
 */
export function reasonWords(code: string) {
  return code
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
}
