/**
 * When a program's hook is asked for an answer, and when what it answers is sent. Pure, and proved by `contracts/asks.contract.ts`; its
 * constants are the contract's own, said again here, since a source takes no value of a contract, and the laws hold the two equal.
 */
import type { AskAgainAfter, AskDue, OnChecksOf, Question, Reached, WriteDue } from '../contracts/asks.contract.ts';

export type { AnswerEnded, Question, Said } from '../contracts/asks.contract.ts';

const BACKSTOP_MS = 30_000;
const LEAST_MS = 1_000;
const LONGEST_THROW_MS = 300_000;

/** Nothing is left to answer: True, or False for a condition, whose try it ends. */
const decided = (q: Question) => q.status === 'True' || (q.status === 'False' && q.kind === 'condition');

/**
 * How a step stands to the checks of its try, a wait past an hour (`AwaitingCondition`) being a wait still.
 * @param reason Why the step stands where it does, as the api serves it.
 */
export const onChecks: OnChecksOf = (reason) => {
  if (reason === 'Checking' || reason === 'AwaitingCondition') return 'waits';
  return reason === 'CheckFailed' ? 'refused' : 'neither';
};

/**
 * Whether a step has reached a condition it waits on.
 * @param checking Whether the step waits on the checks of its try.
 * @param ahead Whether each check listed before the condition passed on that try, in order.
 */
export const reached: Reached = (checking, ahead) => checking && ahead.every((passed) => passed);

/**
 * Whether the hook of a question is called now.
 * @param q What the program knows of the question.
 */
export const askDue: AskDue = (q) => (decided(q) ? q.revisit : q.asked) && !q.calling && q.now >= q.notBefore;

/**
 * How long a question waits before it is asked again, in milliseconds.
 * @param ended How the last call for an answer ended.
 */
export const askAgainAfter: AskAgainAfter = (ended) => {
  if (ended.kind === 'answered') {
    if (ended.again === null) return BACKSTOP_MS;
    return ended.again >= LEAST_MS ? ended.again : LEAST_MS;
  }
  if (ended.throws === 1) return 5_000;
  if (ended.throws === 2) return 20_000;
  if (ended.throws === 3) return 60_000;
  return ended.throws === 4 ? 180_000 : LONGEST_THROW_MS;
};

/** The two say the same word, an absent word, a null one and an empty one being one. */
const sameWord = (a: string | null | undefined, b: string | null | undefined) => (a ?? '') === (b ?? '');

/**
 * Whether an answer is written: whether it says anything the api does not serve already.
 * @param was What the api serves of the question.
 * @param said What the hook answered.
 * @param sameRemedies Whether the fixes of the two are the same.
 */
export const writeDue: WriteDue = (was, said, sameRemedies) =>
  !(
    sameRemedies &&
    was.status === said.status &&
    sameWord(was.reason, said.reason) &&
    sameWord(was.message, said.message) &&
    sameWord(was.subject, said.subject) &&
    sameWord(was.link, said.link)
  );
