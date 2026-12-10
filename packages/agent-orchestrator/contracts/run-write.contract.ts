/**
 * What a write of one part of a run moves of the run's row in the `runs` table (agent-orchestrator, src/run-status/run-row.ts,
 * `runWriteMoves`): every write that names a run puts its row in the same transaction, so the row's `revision`, the run's served
 * `resourceVersion`, moves with each; what else it moves is decided here.
 *
 * - `stamp_revision` is the run's stamp (`runs.stamps()`, `runs.stamp(id)`): what the pass, the informer, the disk sweep and the free
 *   sweep judge a run unchanged by. It moves with every input a pass reads of the run — its record, an ask, a word said before a step was
 *   filed, the claim a node holds on a child it started, each of its markers — and never with the observed status the run controller
 *   writes, which the pass made of those inputs and would otherwise send it round again.
 * - `facts_revision` is the stamp a stats record is written under (`runs.stamp(id, { facts: true })`): the same inputs less a person's
 *   marks (a label, a prune, an assignee put or ended), which change nothing a run's stats count, so a label put on a finished run never
 *   sends it back to its journals.
 * - `open` is set again by every write that moves the stamp, so a run the run controller closed comes back by any write that names it,
 *   from any process; the controller closes it only while the stamp is the one it read (`runs.close(id, stamp)`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A person's marks on a run: a label, a prune, an assignee put, an assignee ended. They count for nothing in a run's stats. */
const PERSON_MARKS = ['labels', 'pruned', 'assignee', 'unassigned'] as const;

/** The markers that move how a run goes or ends: a cancellation, a hold put or lifted, a refresh asked, its waiters released. */
const RUN_COURSE_MARKS = ['cancelled', 'hold', 'unheld', 'refresh', 'released'] as const;

/**
 * The part of a run one write changes: its record, one of its asks, a word said before a step was filed, the claim a node holds on a run it
 * started (`child`), one of its markers, or the observed status the run controller writes (`status`).
 */
export type RunPart = 'record' | 'ask' | 'said' | 'child' | 'status' | (typeof PERSON_MARKS)[number] | (typeof RUN_COURSE_MARKS)[number];

/** What a write moves of the run's row besides its revision: its stamp, the stamp of its facts, and whether it opens the run again. */
export type RunWriteMovesOf = { readonly stamp: boolean; readonly facts: boolean; readonly opens: boolean };

/** Whether `part` is the observed status the run controller writes. */
const isStatus = (part: RunPart) => part === 'status';

/** Whether `part` is a person's mark. */
const isPersonsMark = (part: RunPart) => part === 'labels' || part === 'pruned' || part === 'assignee' || part === 'unassigned';

const runWriteMovesSpec = spec<(part: RunPart) => RunWriteMovesOf>({
  ensures: {
    statusMovesNoStamp: {
      description:
        "The observed status the run controller writes moves neither of the run's stamps, so its own write never sends the run round again",
      condition: ({ input: [part], output }) => !isStatus(part) || (!output.stamp && !output.facts),
    },
    everyInputMovesTheStamp: {
      description:
        "Every write of an input a pass reads of the run — its record, an ask, a word said, a child's claim, any marker — moves its stamp",
      condition: ({ input: [part], output }) => isStatus(part) || output.stamp,
    },
    personsMarksLeaveTheFacts: {
      description: "A person's mark (a label, a prune, an assignee put or ended) leaves the stamp of the run's facts where it was",
      condition: ({ input: [part], output }) => !isPersonsMark(part) || !output.facts,
    },
    everyOtherInputMovesTheFacts: {
      description:
        "Every input of the run but a person's marks moves the stamp of its facts: its record, an ask, a word said, a child's claim, a cancellation, a hold, a refresh, a release",
      condition: ({ input: [part], output }) => isStatus(part) || isPersonsMark(part) || output.facts,
    },
    opensExactlyWithTheStamp: {
      description: 'A write opens the run again exactly when it moves its stamp, so a run closed comes back by any write a pass would read',
      condition: ({ output }) => output.opens === output.stamp,
    },
  },
});

/** `runWriteMoves`' type, which `src/run-status/run-row.ts` takes and the Run door asks of each write it makes of a run's row. */
export type RunWriteMoves = Implementation<typeof runWriteMovesSpec>;
