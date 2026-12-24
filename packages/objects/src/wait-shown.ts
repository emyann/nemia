/**
 * Which of the conditions a step waits on is the one said of it (`waitShownOf`, proved by contracts/wait-shown.contract.ts): the
 * orchestrator words it and the board draws it, so both name the same one.
 */
import type { WaitShownOf } from '../contracts/wait-shown.contract.ts';

/**
 * The place, among a step's conditions, of the one said of the step; null where none is still waited on.
 * @param waits Each condition the step waits on, in the step's order: what was written for its try, and whether it needs a hand.
 */
export const waitShownOf: WaitShownOf = (waits) => {
  const pressing = waits.findIndex((w) => w.status === 'Unknown' && w.byHand);
  if (pressing >= 0) return pressing;
  const written = waits.findIndex((w) => w.status === 'Unknown');
  if (written >= 0) return written;
  const unwritten = waits.findIndex((w) => w.status === null);
  return unwritten >= 0 ? unwritten : null;
};
