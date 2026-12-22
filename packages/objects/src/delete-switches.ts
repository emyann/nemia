/**
 * A run's branch switches on `delete`, judged the same at a shell (`nemia delete --delete-branches --force-unmerged`) and on the MCP port
 * (`deleteBranches`, `forceUnmerged`), and the query a run's delete sends. Pure.
 */
import type { DeleteSwitches, DeleteSwitchesOf } from '../contracts/delete-switches.contract.ts';

/**
 * Whether the switches of a delete may be given, or why not (`contracts/delete-switches.contract.ts`).
 * @param run Whether the object deleted is a run.
 * @param switches The switches given.
 */
export const deleteSwitchesOf: DeleteSwitchesOf = (run, switches) => {
  if (!switches.deleteBranches && !switches.forceUnmerged) return 'taken';
  if (!run) return 'runs-only';
  return switches.deleteBranches ? 'taken' : 'forced-alone';
};

/**
 * The query a run's delete sends: the run forgotten whole always, and each switch given.
 * @param switches The switches given.
 */
export const runDeleteQuery = (switches: DeleteSwitches) => ({
  whole: 'true' as const,
  ...(switches.deleteBranches ? { deleteBranches: 'true' as const } : {}),
  ...(switches.forceUnmerged ? { forceUnmerged: 'true' as const } : {}),
});
