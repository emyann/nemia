/**
 * Whether the feed owes a line for a run or a step, by what it said of it last (agent-orchestrator, src/feed/line-owed.ts, `lineOwed`):
 * its word, the note beside it, and what blocks it, as one text (`blockers`), null where the line says none — as every line written
 * before lines said it, and every wait that does not say it yet.
 *
 * What blocks is what a person has to read, so a new reason, message or fix is news while the step still waits, whether or not its run
 * is at rest; and the same one is never news again, whatever the note beside it says: the note of a condition's refusal is worded anew
 * once its check's task has ended, and that is one stop, not two. A line of before that said none is not said again only to add it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a line says of a run or a step, as this choice reads it: null where it says no note, or nothing that blocks. */
export type LineSaid = { readonly word: string; readonly note: string | null; readonly blockers: string | null };

/** Whether both lines say what blocks. */
const bothBlocked = (last: LineSaid, now: LineSaid) => last.blockers !== null && now.blockers !== null;

const lineOwedSpec = spec<(last: LineSaid | null, now: LineSaid, atRest: boolean) => boolean>({
  ensures: {
    theFirstWordIsSaid: {
      description: 'What the feed has never spoken of is owed a line',
      condition: ({ input: [last], output }) => last !== null || output,
    },
    aNewWordIsSaid: {
      description: 'A word that moved is owed a line',
      condition: ({ input: [last, now], output }) => last === null || last.word === now.word || output,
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
