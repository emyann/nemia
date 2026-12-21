/**
 * Whether the Run door hands back the run it kept for an id or reads the row again, proved by `contracts/kept-run.contract.ts`.
 */
import type { KeptRunOf } from '../../contracts/kept-run.contract.ts';

/**
 * The verdict of a read of one run: the run kept at the stamp the row still has is handed back, unless the program verifies.
 * @param inputs The stamp the run was kept at, the row's stamp now, and whether the program verifies what memory answers.
 */
export const keptRunOf: KeptRunOf = (inputs) =>
  !inputs.verify && inputs.kept !== undefined && inputs.stamp === inputs.kept ? 'kept' : 'read';
