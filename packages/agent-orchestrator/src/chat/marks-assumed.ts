/**
 * What the import of a chat's old files takes as carried already (`contracts/marks-assumed.contract.ts`, its proof), asked as the files of
 * an earlier release are made rows (`src/keyspace/chat-tables.store.ts`). Pure.
 */
import type { MarksAssumed } from '../../contracts/marks-assumed.contract.ts';

/**
 * The ids of `written` taken as carried: each that no mark names where the marks do not read whole, and none where they do.
 * @param written The ids of what was written to be carried to the agent: the messages, or the person's answers.
 * @param marked The ids the marks that read name as carried.
 * @param whole Whether every mark read.
 */
export const marksAssumed: MarksAssumed = (written, marked, whole) => (whole ? [] : written.filter((id) => !marked.includes(id)));
