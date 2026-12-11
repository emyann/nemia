/**
 * The one read of an answer's text that `answerPartOf` (bound.ts) and its contract (`contracts/answer-part.contract.ts`) share: whether a
 * code unit opens a surrogate pair. It lives in a file of its own so the contract imports no code that imports it back.
 */

/**
 * Whether `unit`, one UTF-16 code unit, opens a surrogate pair.
 * @param unit One code unit of the answer's text.
 */
export const opensPair = (unit: string) => unit >= '\u{D800}' && unit <= '\u{DBFF}';
