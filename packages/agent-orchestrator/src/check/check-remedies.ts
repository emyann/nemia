/**
 * What Nemia works out of a check that did not pass, from the facts `checkUnblock` reads and never from its word: the ways out it gives
 * (`checkRemedies`, proved by contracts/check-remedies.contract.ts), and whether they can be acted on now, or are the record of what an
 * earlier try offered (`remedyPressable`, proved by contracts/remedy-pressable.contract.ts). Pure.
 */
import type { CheckRemediesOf } from '../../contracts/check-remedies.contract.ts';
import type { RemedyPressableOf } from '../../contracts/remedy-pressable.contract.ts';

/**
 * The ways out Nemia gives a check that did not pass, the recommended one first: none for a check with nothing to get out of; its check run
 * again first where it judged nothing or its writer says so; run again once mended where a person mends it, or where the step has no
 * session to try again; else the step tried again.
 * @param check How the check went, as `checkUnblock` reads it.
 * @param session Whether the step has a session to try again: a wait node has none.
 */
export const checkRemedies: CheckRemediesOf = (check, session) => {
  if (check.result !== 'failed' && check.result !== 'unfinished') return [];
  if (check.result === 'unfinished' || check.killedBy === 'machine' || check.written === 'recheck')
    return session ? ['recheck', 'retry'] : ['recheck'];
  if (!session) return ['recheck-mended'];
  const persons = check.written === 'person' || (check.written === null && check.action === 'FailStep');
  return persons ? ['recheck-mended', 'retry'] : ['retry', 'recheck'];
};

/**
 * Whether a blocker's remedies can be acted on now: those of the try the step is on, while it waits on a person.
 * @param at Whether the try is the one the step is on, and whether the step waits on a person.
 */
export const remedyPressable: RemedyPressableOf = (at) => at.current && at.waitsOnPerson;
