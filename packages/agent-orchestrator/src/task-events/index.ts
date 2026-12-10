/**
 * The face of the runtime's tasks as rows (`task-events.store.ts`): the rows layer, the import of the journals of before and the removal
 * of their copy, and the pure decision of what the import takes (`task-events.ts`).
 */
export { fileLinesOf, journalImportOf } from './task-events.ts';
export { taskEntriesInserted, importedCopySwept, journalsMoved, TaskRefused, taskEventRows } from './task-events.store.ts';
export type { JournalsImported, TaskForgotten, TaskMark, TaskRefusal } from './task-events.store.ts';
