/**
 * What decides when a run leaves the run controller's working set (`working-set.verb.ts`): finished, and owed nothing more. Pure, proved
 * by `contracts/working-set.contract.ts`.
 */
import type { LeavesWorkingSet } from '../../contracts/working-set.contract.ts';

/**
 * Whether a run leaves the run controller's working set after its reconcile: finished, and owed nothing more
 * (`contracts/working-set.contract.ts`).
 * @param run What the reconcile read of the run.
 */
export const leavesWorkingSet: LeavesWorkingSet = (run) =>
  run.finished && run.statusSettled && run.statsSettled && run.worktreeSettled && run.feedSaid;
