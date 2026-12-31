/** The door of the layer that keeps the store's files: its pure decisions and words, for the folders beside it. */
export { FILE_CLASSES } from './store-files.ts';
export {
  fileOpened,
  filesRead,
  goneAs,
  listingDue,
  productWritten,
  type FilesFrom,
  type FileSeen,
  type ListingFacts,
  type ProductRow,
  type ProductState,
} from './products.ts';
export {
  folderClass,
  folderWritten,
  runFolderOf,
  type FolderMeasure,
  type FolderRow,
  type RunFolder,
  type RunFolderKind,
  type RunFolderState,
} from './folders.ts';
export { isLeftBehind, leftDue, type StepAt } from './left.ts';
export { GIT_NAME, metIn } from './met.ts';
export {
  foundNote,
  isPart,
  removedNote,
  stepFileName,
  stepFileOf,
  strayBound,
  strayFate,
  strayKey,
  strayMost,
  strayWhere,
  STRAY_KEPT,
  transcriptName,
  transcriptOf,
  uploadOf,
  uploadOwner,
  waitsNote,
  type FilesMet,
  type StrayHeld,
  type StrayKind,
  type StrayName,
  type StrayOwner,
  type StraySized,
} from './strays.ts';
export type { UploadBegun, UploadHeld } from './uploads.ts';
