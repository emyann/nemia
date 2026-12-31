/**
 * What a folder step left in its work folder when it signed off (contracts/work-left.contract.ts): whether the folder is counted now
 * (`leftDue`), and whether a file of it counts (`isLeftBehind`). Pure decisions, each proved law by law; `folders.store.ts` reads for them.
 */
import type { IsLeftBehind, LeftDue } from '../../contracts/work-left.contract.ts';

export type { StepAt } from '../../contracts/work-left.contract.ts';

/**
 * Whether a work folder is counted now.
 * @param last The last try that signed off in the folder, or null where none did.
 * @param counted The try the folder was last counted at, or null for one never counted.
 */
export const leftDue: LeftDue = (last, counted) =>
  last !== null && (counted === null || counted.step !== last.step || counted.try !== last.try || counted.task !== last.task);

/**
 * Whether a file of a work folder is left behind: neither copied in by the run nor held by a files folder as it stands.
 * @param file The file in the work folder.
 * @param copy The file at the same path in the files folder of a step that worked there, or null.
 */
export const isLeftBehind: IsLeftBehind = (file, copy) =>
  !file.given && !(copy !== null && copy.size === file.size && copy.writtenMs >= file.writtenMs);
