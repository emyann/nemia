/**
 * The attempt of a task a read names, and the words it is refused with: what the reads of an attempt share, a transcript and a page of a
 * stream.
 */

/**
 * Why a read refuses the attempt it names, or `undefined` where it names none or one the task has: `attempt` a whole number among
 * `attempts`' `n`.
 * @param attempts The task's attempts, each by its number `n`.
 * @param attempt The attempt the read names, or undefined where it names none (the latest).
 */
export const attemptRefusal = (attempts: readonly { readonly n: number }[], attempt: unknown) => {
  if (attempt === undefined || attempts.some((a) => a.n === attempt)) return undefined;
  const has = attempts.length ? `its attempts are ${attempts.map((a) => a.n).join(', ')}` : 'it has no attempt yet';
  return `\`attempt: ${JSON.stringify(attempt)}\` is no attempt of this task: ${has}. Name one of them, or none to read the latest.`;
};
