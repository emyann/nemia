/**
 * What the import of a task's journal file takes of it (`journalImportOf`, proved by `contracts/journal-import.contract.ts`), and the
 * file's text read as lines (`fileLinesOf`). Pure: the rows are written by `task-events.store.ts`.
 */
import { Option, Schema } from 'effect';
import type { JournalImportOf } from '../../contracts/journal-import.contract.ts';

/**
 * The lines of a journal file the rows do not hold yet, and the mark the task's row takes.
 * @param file The file as read: its complete lines, whether a torn line follows, its size and its mark.
 * @param held The rows the table holds of the task already.
 */
export const journalImportOf: JournalImportOf = (file, held) => {
  const missing = Math.max(file.lines - held, 0);
  const carried = file.mark !== null && file.mark.bytes === file.size && !file.torn && held <= file.lines;
  return {
    from: missing === 0 ? file.lines : held,
    count: missing,
    mark: carried && file.mark !== null ? { attempts: file.mark.attempts, events: file.lines } : null,
  };
};

/**
 * A journal file's text as its complete, non-empty lines, and whether a last line with no newline follows (a write cut short).
 * @param text The file's text.
 */
export const fileLinesOf = (text: string) => {
  const end = text.lastIndexOf('\n') + 1;
  return { lines: text.slice(0, end).split('\n').filter(Boolean), torn: end < text.length };
};

/**
 * A journal line as a row's `doc`: its JSON as it is, or, where it is none, its text as a JSON string, for the runtime's decoder to refuse
 * by place as it does a line of a file.
 * @param line One line of a journal file.
 */
export const docOfLine = (line: string) =>
  Option.isSome(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(line)) ? line : JSON.stringify(line);
