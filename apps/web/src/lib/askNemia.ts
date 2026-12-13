import type { AskWords } from '../../contracts/ask-nemia.contract.ts';

/**
 * The words a page puts in Nemia's composer to ask her about a factory over a range of days.
 * @param about The factory, the first and last UTC day of the range, and the page's question.
 */
export const askWords: AskWords = (about) =>
  'In the factory ' + about.factory + ', from ' + about.from + ' to ' + about.to + ': ' + about.question;
