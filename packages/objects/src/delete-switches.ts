/**
 * The choices of a `delete`, judged the same at a shell (`nemia delete --products --cancel-runs --delete-branches --force-unmerged`), on
 * the MCP port (`products`, `cancelRuns`, `deleteBranches`, `forceUnmerged`) and in the board's dialogs; what becomes of the files the
 * steps produced where nobody said; and the query each delete sends. Pure.
 */
import type { DeletedKind, DeleteSwitches, DeleteSwitchesOf, ProductsFateOf } from '../contracts/delete-switches.contract.ts';

/**
 * The kind deleted as its choices go: a run, a factory, or any other, which takes none.
 * @param kind The kind's name, as discovery says it.
 */
export const deletedKindOf = (kind: string) => (kind === 'Run' || kind === 'Factory' ? kind : 'other') satisfies DeletedKind;

/**
 * Whether the choices of a delete may be given, or why not (`contracts/delete-switches.contract.ts`).
 * @param kind The kind deleted.
 * @param switches The choices given.
 */
export const deleteSwitchesOf: DeleteSwitchesOf = (kind, switches) => {
  if (kind !== 'Run' && (switches.deleteBranches || switches.forceUnmerged)) return 'runs-only';
  if (kind !== 'Factory' && switches.cancelRuns) return 'factories-only';
  if (kind === 'other' && switches.products !== null) return 'no-products';
  return switches.forceUnmerged && !switches.deleteBranches ? 'forced-alone' : 'taken';
};

/**
 * What becomes of the files the steps produced (`contracts/delete-switches.contract.ts`): what was asked, else a run's go with it and a
 * factory's stay.
 * @param kind What is deleted.
 * @param asked What was asked of the files, null where nobody said.
 */
export const productsFateOf: ProductsFateOf = (kind, asked) => asked ?? (kind === 'Run' ? 'delete' : 'keep');

/**
 * The query a run's delete sends: the run forgotten whole always, and each choice given.
 * @param switches The choices given.
 */
export const runDeleteQuery = (switches: Omit<DeleteSwitches, 'cancelRuns'>) => ({
  whole: 'true' as const,
  ...(switches.deleteBranches ? { deleteBranches: 'true' as const } : {}),
  ...(switches.forceUnmerged ? { forceUnmerged: 'true' as const } : {}),
  ...(switches.products === null ? {} : { products: switches.products }),
});

/**
 * The query a factory's delete sends: each choice given.
 * @param switches The choices given.
 */
export const factoryDeleteQuery = (switches: Pick<DeleteSwitches, 'products' | 'cancelRuns'>) => ({
  ...(switches.products === null ? {} : { products: switches.products }),
  ...(switches.cancelRuns ? { cancelRuns: 'true' as const } : {}),
});
