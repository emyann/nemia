/**
 * Whether the feed owes a line for a run or a step, by what it said of it last (agent-orchestrator, src/feed/line-owed.ts, `lineOwed`):
 * its word, the note beside it, and what blocks it, as one text (`blockers`), null where the line says none — as every line written
 * before lines said it, and every wait that does not say it yet.
 *
 * What blocks is what a person has to read, so a new reason, message or fix is news while the step still waits, whether or not its run
 * is at rest; and the same one is never news again, whatever the note beside it says: the note of a condition's refusal is worded anew
 * once its check's task has ended, and that is one stop, not two. A line of before that said none is not said again only to add it.
 *
 * What a step's word stands for is its code (`code`): a release words the same state anew, and a run at rest did nothing since, so its
 * step's new word under the code it had is a change of wording and no news.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a line says of a run or a step, as this choice reads it: null where it says no note, or nothing that blocks; and `code`, the state
 * its word stands for, null where the word alone tells it.
 */
export type LineSaid = {
  readonly word: string;
  readonly note: string | null;
  readonly blockers: string | null;
  readonly code: string | null;
};

/** Whether both lines say what blocks. */
const bothBlocked = (last: LineSaid, now: LineSaid) => last.blockers !== null && now.blockers !== null;

/** Whether `now` is `last` in other words: the state it stands for is the one said last, on a run at rest. */
const sameStateAtRest = (last: LineSaid, now: LineSaid, atRest: boolean) => atRest && last.code !== null && last.code === now.code;

const lineOwedSpec = spec<(last: LineSaid | null, now: LineSaid, atRest: boolean) => boolean>({
  ensures: {
    theFirstWordIsSaid: {
      description: 'What the feed has never spoken of is owed a line',
      condition: ({ input: [last], output }) => last !== null || output,
    },
    aNewWordIsSaid: {
      description: 'A word that moved is owed a line, but where a run at rest says the same state in other words',
      condition: ({ input: [last, now, atRest], output }) =>
        last === null || last.word === now.word || sameStateAtRest(last, now, atRest) || output,
    },
    aNewWordingAtRestIsNotSaid: {
      description: 'A state said last is owed none for its new words while its run is at rest, unless what blocks it changed',
      condition: ({ input: [last, now, atRest], output }) =>
        last === null || !sameStateAtRest(last, now, atRest) || (bothBlocked(last, now) && last.blockers !== now.blockers) || !output,
    },
    aNewReasonOrFixIsSaid: {
      description: 'What blocks having changed while the word stands is owed a line, at rest or not',
      condition: ({ input: [last, now], output }) => last === null || !bothBlocked(last, now) || last.blockers === now.blockers || output,
    },
    theSameStopIsSaidOnce: {
      description: 'The same word stopped by the same thing is owed none, whatever the note beside it says',
      condition: ({ input: [last, now], output }) =>
        last === null || last.word !== now.word || !bothBlocked(last, now) || last.blockers !== now.blockers || !output,
    },
    aNoteThatMovedIsSaid: {
      description: 'Where either says nothing that blocks, a note that moved is owed a line while the run is not at rest',
      condition: ({ input: [last, now, atRest], output }) =>
        last === null || bothBlocked(last, now) || atRest || last.note === now.note || output,
    },
    nothingNewIsNotSaid: {
      description: 'Where either says nothing that blocks, the same word is owed none where its note stands or its run is at rest',
      condition: ({ input: [last, now, atRest], output }) =>
        last === null || bothBlocked(last, now) || last.word !== now.word || !(atRest || last.note === now.note) || !output,
    },
  },
});

/** `lineOwed`'s type, which `src/feed/line-owed.ts` takes. */
export type LineOwed = Implementation<typeof lineOwedSpec>;
