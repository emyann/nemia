/**
 * The run controller's working set: the unfinished runs it holds in memory, and the rule by which a run leaves it. Pure.
 */
import type { LeavesWorkingSet } from '../../contracts/working-set.contract.ts';

export type { Leaving } from '../../contracts/working-set.contract.ts';

/**
 * Whether a run leaves the working set after its reconcile: finished, and owed nothing more (`contracts/working-set.contract.ts`).
 * @param run What the reconcile read of the run.
 */
export const leavesWorkingSet: LeavesWorkingSet = (run) =>
  run.finished && run.statusSettled && run.statsSettled && run.worktreeSettled && run.feedSaid;
