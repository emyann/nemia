/**
 * The folders a run leaves behind: which folder of the store is a run's to have a row (`runFolderOf`), what a look at one writes of its
 * row (`folderWritten`, contracts/run-folder.contract.ts), and the class of each kind (`folderClass`). Pure decisions, each proved law by
 * law. One store writes the rows (`folders.store.ts`), and asks `folderWritten` before each write.
 */
import type { FolderMeasure, FolderWritten, RunFolderKind, RunFolderOf } from '../../contracts/run-folder.contract.ts';
import type { FileClass } from './store-files.ts';

export type { FolderMeasure, FolderRow, RunFolder, RunFolderKind, RunFolderState } from '../../contracts/run-folder.contract.ts';

/**
 * The class of a folder of a run: a person handed its inputs, and what its steps and its tools leave is a byproduct.
 * @param kind What the folder is.
 */
export const folderClass = (kind: RunFolderKind) => (kind === 'inputs' ? 'upload' : 'byproduct') satisfies FileClass;

/**
 * Which folder of its run a name of the store is (contracts/run-folder.contract.ts), null for one that has no row.
 * @param found The name as a look finds it.
 */
export const runFolderOf: RunFolderOf = ({ top, folder, leaf, directory }) => {
  if (!directory) return null;
  if (top === 'worktrees' && !folder.startsWith('.')) {
    if (leaf === null) return { kind: 'worktree', name: folder };
    return leaf === 'node_modules' ? { kind: 'dependencies', name: folder } : null;
  }
  if (top !== 'runs') return null;
  if (leaf !== null) return folder === 'work' ? { kind: 'work', name: leaf } : null;
  return folder === 'cache' || folder === 'home' || folder === 'inputs' ? { kind: folder, name: '' } : null;
};

/** Whether a row's measure is the one just read. */
const isSame = (held: FolderMeasure | null, read: FolderMeasure) => held !== null && held.size === read.size && held.files === read.files;

/**
 * What a look writes of a folder's row (contracts/run-folder.contract.ts): nothing where the row says already what is there.
 * @param held The folder's row, or null where it has none.
 * @param seen What the look found of the folder.
 */
export const folderWritten: FolderWritten = (held, seen) => {
  if (!seen.there) return held === null || held.state === 'gone' ? { kind: 'none' } : { kind: 'put', row: { ...held, state: 'gone' } };
  if (held === null || held.state === 'gone') return { kind: 'put', row: { state: 'there', measure: seen.measure } };
  if (seen.measure === null || isSame(held.measure, seen.measure)) return { kind: 'none' };
  return { kind: 'put', row: { state: 'there', measure: seen.measure } };
};
