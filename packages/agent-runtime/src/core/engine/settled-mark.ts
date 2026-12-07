/**
 * A store's settled marks (`contracts/settled-mark.contract.ts`): what it keeps of a settled task the engine's passes no longer read,
 * so that a fresh engine's first pass skips it without opening its journal.
 *
 * A mark is a cache of a pure fold, never a source of truth, and the files store honours one only where its journal is the size it
 * was when the mark was written (`markOf`): a journal is appended to and never edited, so any append since makes the mark lapse and
 * the task is folded, as it was before marks. Any doubt — no journal, another size, a line that does not decode, an unreadable
 * file — is a task folded.
 */
import { Option, Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import type { MarkDivergence, MarkLine, MarkOf, SettledMark } from '../../../contracts/settled-mark.contract.ts';
import { nameFor } from '../name.ts';
import type { Sighting } from '../state.ts';
import { withFeedLock } from './feed.ts';
import { countRead, countWrite } from './tally.ts';

export type { SettledMark };

/** The file of the files store's marks, one line each, under the store's folder. */
const MARKS_FILE = 'settled.jsonl';

/**
 * The mark a store honours for a task, or none: its last line, only where the journal is still the size it was then.
 * @param line The last line the store has for the task, if any.
 * @param size The task's journal's size now, none where it has no journal.
 */
export const markOf: MarkOf = (line, size) =>
  line === undefined || size === undefined || line.bytes !== size ? undefined : { taskId: line.taskId, attempts: line.attempts };

/**
 * Why a task skipped on its mark should not have been, or none: the memo's proof, asked of every such skip in `verify`.
 * @param mark The mark the pass skipped the task on.
 * @param fresh What the task's journal says of it now.
 */
export const markDivergence: MarkDivergence = (mark, fresh) =>
  !fresh.settled
    ? 'the store marked it settled, and its journal says it is not'
    : !fresh.decidesNothing
      ? 'the store marked it settled, and it decides something'
      : fresh.attempts !== mark.attempts
        ? `the store marked it with ${mark.attempts} attempts, and its journal holds ${fresh.attempts}`
        : undefined;

/**
 * Whether an observation lists a session of a marked task: one a harness shows although the pass did not look for it.
 * @param mark The task's mark.
 * @param observed What the harnesses listed.
 */
export const sightedOf = (mark: SettledMark, observed: ReadonlyMap<string, Sighting>) => {
  for (let n = 1; n <= mark.attempts; n++) if (observed.has(nameFor(mark.taskId, n))) return true;
  return false;
};

const LineSchema = Schema.Struct({ taskId: Schema.String, attempts: Schema.Number, bytes: Schema.Number });
const lineOf = Schema.decodeUnknownOption(Schema.fromJsonString(LineSchema));
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

/**
 * The lines of the marks file, the last of each task, in the order of their last appearance; a line that does not decode is skipped.
 * @param text The file's text.
 */
const lastLines = (text: string) => {
  const last = new Map<string, MarkLine>();
  for (const raw of text.split('\n')) {
    const line = raw === '' ? Option.none() : lineOf(raw);
    if (Option.isNone(line) || !whole(line.value.attempts) || !whole(line.value.bytes)) continue;
    last.delete(line.value.taskId);
    last.set(line.value.taskId, line.value);
  }
  return last;
};

const textOf = (file: string) => {
  try {
    const text = fs.readFileSync(file, 'utf8');
    countRead(Buffer.byteLength(text));
    return text;
  } catch (cause) {
    if (cause instanceof Error && 'code' in cause && cause.code === 'ENOENT') return '';
    throw cause;
  }
};

/** Whether `file` ends in a line cut short: it has bytes, and the last is not a newline. */
const endsCut = (file: string) => {
  const size = sizeOf(file);
  if (!size) return false;
  const fd = fs.openSync(file, 'r');
  try {
    const last = Buffer.alloc(1);
    fs.readSync(fd, last, 0, 1, size - 1);
    return last[0] !== 10;
  } finally {
    fs.closeSync(fd);
  }
};

const sizeOf = (file: string) => {
  try {
    return fs.statSync(file).size;
  } catch {
    return undefined;
  }
};

/**
 * The files store's marks, in one file under `root`.
 * @param root The store's folder.
 * @param journalFile Where a task's journal is.
 * @param lockWaitMs How long a write waits for the feed's lock.
 */
export const filesMarks = (root: string, journalFile: (taskId: string) => string, lockWaitMs: number) => {
  const file = path.join(root, MARKS_FILE);
  return {
    /** The marks of tasks whose journal is the size it was when the mark was written; the file read once, a stat for each task. */
    marked: () => [...lastLines(textOf(file)).values()].flatMap((line) => markOf(line, sizeOf(journalFile(line.taskId))) ?? []),
    /**
     * One line for each of `marks` whose journal exists, with its size now, appended in one write; each journal is stat'd under
     * the feed's lock, where `forget` cannot run between.
     */
    mark: (marks: readonly SettledMark[]) => {
      withFeedLock(
        root,
        () => {
          const lines = marks.flatMap(({ taskId, attempts }) => {
            const bytes = sizeOf(journalFile(taskId));
            return bytes === undefined ? [] : JSON.stringify({ taskId, attempts, bytes } satisfies MarkLine) + '\n';
          });
          if (!lines.length) return;
          fs.appendFileSync(file, (endsCut(file) ? '\n' : '') + lines.join(''));
          countWrite();
        },
        lockWaitMs,
      );
    },
    /**
     * The file without any line of `taskIds`, and without the duplicate lines of the others: what keeps it one line to a task.
     * Under the feed's lock.
     */
    without: (taskIds: readonly string[]) => {
      if (!fs.existsSync(file)) return;
      const gone = new Set(taskIds);
      const kept = [...lastLines(textOf(file)).values()].filter((line) => !gone.has(line.taskId));
      const temp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(temp, kept.map((line) => JSON.stringify(line) + '\n').join(''));
      fs.renameSync(temp, file);
      countWrite();
    },
  };
};
