/**
 * A factory's delete, judged (`packages/agent-orchestrator/contracts/factory-deletion.contract.ts` says each law): what an ask of it
 * does, and what a pass does next of one under way. Pure: the store reads what is left, the pass does what is answered.
 */
import type { FactoryDeletionAsked, FactoryDeletionStep } from '../../../contracts/factory-deletion.contract.ts';

/**
 * What an ask to delete a factory does.
 * @param asked What the ask reads: a delete under way, whether a run is not finished, and whether it cancels them.
 */
export const factoryDeletionAsked: FactoryDeletionAsked = (asked) => {
  const { underway, unfinished, cancelRuns } = asked;
  if (underway !== 'none') return underway === 'waits' && cancelRuns ? 'cancelToo' : 'already';
  return unfinished && !cancelRuns ? 'refused' : 'start';
};

/**
 * What a pass does next of a factory's delete.
 * @param left What is left of the factory, read afresh.
 */
export const factoryDeletionStep: FactoryDeletionStep = (left) => {
  if (left.cancelRuns && left.uncancelled) return 'cancelRun';
  if (left.removable) return 'removeRun';
  if (left.uncancelled || left.waitedOn) return 'wait';
  if (left.factoryThere) return 'removeFactory';
  return left.leftovers ? 'clear' : 'done';
};
