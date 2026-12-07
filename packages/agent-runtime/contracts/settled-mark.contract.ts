/**
 * A settled mark (agent-runtime, src/core/engine/settled-mark.ts): what a store keeps of a settled task the engine's passes no longer
 * read, so that a fresh engine's first pass skips it without opening its journal. A settled task's fold is final (`settledQuiet`): it
 * decides nothing on any pass, and nothing an append can say makes it unsettled. So a mark says only that the task settled and how many
 * attempts it made, the names its sessions go by, and a store honours it only while nothing has been appended to the task since the
 * mark was written.
 *
 * Two decisions, each proved here:
 * - `markOf`: the files store's. A mark line records the journal's size when it was written; the store honours the task's last line
 *   only where the journal is still that size, since a journal is appended to and never edited, and gives the task up to a fold where
 *   it is not, or where the journal is gone.
 * - `markDivergence`: the memo's proof (`verify`, on in the engine's tests). A task a pass skipped on its mark is folded all the same,
 *   and the skip is wrong where the fold is not settled, decides anything, or made another number of attempts.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a store keeps of a settled task: its id, and how many attempts it made (`nameFor(taskId, n)` for `n` from 1 to `attempts`). */
export type SettledMark = { taskId: string; attempts: number };

/** One line of the files store's marks: a mark, and the size in bytes of the task's journal when it was written. */
export type MarkLine = SettledMark & { bytes: number };

/** What the memo's proof reads of a task's fresh fold: whether it settled, its attempts, and whether `decide` answers nothing of it. */
export type MarkedFold = { settled: boolean; attempts: number; decidesNothing: boolean };

/** Whether `n` is a count or a size: a whole number, at least 0, that a double holds exactly. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

const markOfSpec = spec<(line: MarkLine | undefined, size: number | undefined) => SettledMark | undefined>({
  requires: ({ input: [line, size] }) =>
    (line === undefined || (whole(line.attempts) && whole(line.bytes))) && (size === undefined || whole(size)),
  ensures: {
    noJournalNoMark: {
      description: 'A task whose journal is gone is honoured no mark: a task filed again under its id is folded',
      condition: ({ input: [, size], output }) => (size === undefined ? output === undefined : true),
    },
    noLineNoMark: {
      description: 'A task the store has no line for has no mark',
      condition: ({ input: [line], output }) => (line === undefined ? output === undefined : true),
    },
    honouredExactlyAtItsSize: {
      description: 'A mark is honoured exactly when its journal is the size it was when the mark was written: nothing appended since',
      condition: ({ input: [line, size], output }) =>
        line === undefined || size === undefined ? true : (output !== undefined) === (line.bytes === size),
    },
    carriesItsLine: {
      description: 'An honoured mark says the task and the attempts its line wrote, and no other',
      condition: ({ input: [line], output }) =>
        output === undefined ? true : line !== undefined && output.taskId === line.taskId && output.attempts === line.attempts,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type MarkOf = Implementation<typeof markOfSpec>;

const markDivergenceSpec = spec<(mark: SettledMark, fresh: MarkedFold) => string | undefined>({
  requires: ({ input: [mark, fresh] }) => whole(mark.attempts) && whole(fresh.attempts),
  ensures: {
    divergesUnlessSettled: {
      description: 'A task skipped on its mark whose journal says it is not settled is a divergence',
      condition: ({ input: [, fresh], output }) => (!fresh.settled ? output !== undefined : true),
    },
    divergesOnAnAction: {
      description: 'A task skipped on its mark that decides anything is a divergence',
      condition: ({ input: [, fresh], output }) => (!fresh.decidesNothing ? output !== undefined : true),
    },
    divergesOnAnotherAttemptCount: {
      description:
        'A task skipped on its mark whose journal holds another number of attempts is a divergence: its sessions go by other names',
      condition: ({ input: [mark, fresh], output }) => (fresh.attempts !== mark.attempts ? output !== undefined : true),
    },
    agreesOtherwise: {
      description: 'A settled task that decides nothing, with the attempts its mark says, was rightly skipped',
      condition: ({ input: [mark, fresh], output }) =>
        fresh.settled && fresh.decidesNothing && fresh.attempts === mark.attempts ? output === undefined : true,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type MarkDivergence = Implementation<typeof markDivergenceSpec>;
