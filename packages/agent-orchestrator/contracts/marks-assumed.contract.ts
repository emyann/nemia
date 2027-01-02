/**
 * What the import of a chat's old files takes as carried already (agent-orchestrator, src/chat/marks-assumed.ts): the messages written to
 * the agent and the person's answers, each owed to it until a mark of the keeper's names it. Pure. A mark that does not read must not make
 * owed again what was carried: a message would be said twice, and an answer carried twice would keep again an allow rule the person took
 * back. So where the file of the marks does not read whole, everything written that no mark names is taken as carried; where it does, what
 * no mark names is owed and stays so.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const marksAssumedSpec = spec<(written: readonly string[], marked: readonly string[], whole: boolean) => readonly string[]>({
  ensures: {
    owedStaysOwed: {
      description: 'Where the marks read whole, nothing is taken as carried',
      condition: ({ input: [, , whole], output }) => (whole ? output.length === 0 : true),
    },
    unreadMarksOweNothing: {
      description: 'Where the marks do not read whole, each id written is named by a mark or taken as carried',
      condition: ({ input: [written, marked, whole], output }) =>
        whole ? true : written.every((id) => marked.includes(id) || output.includes(id)),
    },
    onlyTheUnmarkedIsAssumed: {
      description: 'Only an id written that no mark names is taken as carried',
      condition: ({ input: [written, marked], output }) => output.every((id) => written.includes(id) && !marked.includes(id)),
    },
  },
});

/** `marksAssumed`'s type, which `src/chat/marks-assumed.ts` takes: asked as the files of an earlier release are made rows. */
export type MarksAssumed = Implementation<typeof marksAssumedSpec>;
