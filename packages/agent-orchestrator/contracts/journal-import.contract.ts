/**
 * What the import takes of one task's journal file (agent-orchestrator, src/task-events/task-events.ts, `journalImportOf`): the
 * runtime's journals of before (`<store>/engine/tasks/<id>.jsonl`) move into the store's `task_events` rows once, at the first open of
 * the store after the upgrade, and a restart finishes an import cut short.
 *
 * The rows are the journal's lines in order, one row a line, its place in the journal its `seq`. A journal is appended to and never
 * edited, so the rows the table already holds of the task are the file's first lines: the import takes the lines past them, and a file
 * whose lines the table holds already gives nothing, which is what makes a second import of it a no-op. A last line with no newline (a
 * write cut short) is not a line here: `lines` counts the complete ones alone, and the caller counts the torn one skipped.
 *
 * The files store's settled mark of the task (`settled.jsonl`, its attempts and the journal's size when it was written) is carried as the
 * row's mark only where it still holds of the file (its size is the file's, and nothing is torn) and the rows will then be the file's
 * lines, whole: the mark then names that many events, so the store honours it exactly while nothing is appended. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The files store's mark of a task, as its last line in `settled.jsonl` says it: its attempts, and the journal's size in bytes then. */
export type FileMark = { readonly attempts: number; readonly bytes: number };

/** One journal file, as the import read it: its complete lines, whether a torn one follows, its size in bytes, and its mark. */
export type JournalFile = { readonly lines: number; readonly torn: boolean; readonly size: number; readonly mark: FileMark | null };

/**
 * What the import writes of the file: the lines from `from` (0-based) on, `count` of them, each at `seq` its place plus one; and the mark
 * the task's row takes, its attempts and the events it names, or null for none.
 */
export type JournalImport = {
  readonly from: number;
  readonly count: number;
  readonly mark: { readonly attempts: number; readonly events: number } | null;
};

/** Whether `n` is a whole number from 0 that a double holds exactly. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

const journalImportSpec = spec<(file: JournalFile, held: number) => JournalImport>({
  requires: ({ input: [file, held] }) =>
    whole(held) &&
    whole(file.lines) &&
    whole(file.size) &&
    (file.mark === null || (whole(file.mark.attempts) && whole(file.mark.bytes))),
  ensures: {
    takesTheLinesPastTheRowsHeld: {
      description: 'The lines the table does not hold yet are taken, from the first it lacks to the last complete one',
      condition: ({ input: [file, held], output }) => file.lines <= held || (output.from === held && output.count === file.lines - held),
    },
    aJournalHeldWholeGivesNothing: {
      description: 'A file whose lines the table already holds, every one, gives no line, from its end',
      condition: ({ input: [file, held], output }) => file.lines > held || (output.count === 0 && output.from === file.lines),
    },
    theMarkIsCarriedWhileItHolds: {
      description:
        'The mark is carried, with its attempts and the file’s line count as its events, where its size is the file’s, nothing is torn and the rows will be the file’s lines',
      condition: ({ input: [file, held], output }) =>
        file.mark === null ||
        file.mark.bytes !== file.size ||
        file.torn ||
        held > file.lines ||
        (output.mark !== null && output.mark.attempts === file.mark.attempts && output.mark.events === file.lines),
    },
    noMarkThatDoesNotHold: {
      description: 'No mark is carried where the file has none, its size is another, a line is torn or the table holds more than the file',
      condition: ({ input: [file, held], output }) =>
        output.mark === null || (file.mark !== null && file.mark.bytes === file.size && !file.torn && held <= file.lines),
    },
  },
});

/** `journalImportOf`'s type, which `src/task-events/task-events.ts` takes: one journal file, read against the rows held of its task. */
export type JournalImportOf = Implementation<typeof journalImportSpec>;
