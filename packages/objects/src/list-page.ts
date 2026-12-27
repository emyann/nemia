/**
 * How a list is read whole, page by page, past the api's bound on an answer (`ANSWER_MOST`), the same for the api's own watch and for a
 * client: a page refused for its length (the cause `AnswerTooLong`) is asked again from the same place at half as many objects
 * (`pageJudged`), and any other refusal is the reader's at once. Each reader asks its pages its own way; what is decided is decided here.
 */
import type { PageAnswered, PageJudgedOf } from '../contracts/list-page.contract.ts';
import type { Status } from './api-errors.ts';

export type { PageAnswered };

/**
 * What a reader of a whole list does with a page of it: takes one answered, asks one refused for its length again at half the size, and
 * refuses as the list did for anything else, a page of one object past the bound alone among it (`contracts/list-page.contract.ts`).
 * @param answered How the list answered the page.
 * @param limit How many objects the page asked at most.
 */
export const pageJudged: PageJudgedOf = (answered, limit) => {
  if (answered === 'answered') return { kind: 'take' };
  if (answered === 'past-bound' && limit > 1) return { kind: 'smaller', limit: Math.floor(limit / 2) };
  return { kind: 'refuse' };
};

/**
 * How a list that refused a page answered it: for its length, where a cause of the refusal is `AnswerTooLong`, or for anything else.
 * @param refusal The api's refusal of the page.
 */
export const pageRefusedAs = (refusal: Status) =>
  ((refusal.details?.causes ?? []).some((cause) => cause.reason === 'AnswerTooLong') ? 'past-bound' : 'refused') satisfies PageAnswered;
