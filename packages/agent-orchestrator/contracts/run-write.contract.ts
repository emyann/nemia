/**
 * What a write of one part of a run moves of the run's row in the `runs` table (agent-orchestrator, src/run-status/run-row.ts,
 * `runWriteMoves`): every write that names a run puts its row in the same transaction, so the row's `revision`, the run's served
 * `resourceVersion`, moves with each; what else it moves is decided here.
 *
 * - `stamp_revision` is the run's stamp (`runs.stamps()`, `runs.stamp(id)`): what the pass, the informer, the disk sweep and the free
 *   sweep judge a run unchanged by. It moves with every input a pass reads of the run — its record, an ask, a word said before a step was
 *   filed, the claim a node holds on a child it started, each of its markers — and never with the observed status the run controller
 *   writes, which the pass made of those inputs and would otherwise send it round again.
 * - `open` is set again by every write that moves the stamp, so a run the run controller closed comes back by any write that names it,
 *   from any process; the controller closes it only while the stamp is the one it read (`runs.close(id, stamp)`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A person's marks on a run: a label, a prune, an assignee put, an assignee ended. */
const PERSON_MARKS = ['labels', 'pruned', 'assignee', 'unassigned'] as const;

/** The markers that move how a run goes or ends: a cancellation, a hold put or lifted, a refresh asked, its waiters released. */
const RUN_COURSE_MARKS = ['cancelled', 'hold', 'unheld', 'refresh', 'released'] as const;

/**
 * The part of a run one write changes: its record, one of its asks, a word said before a step was filed, the claim a node holds on a run it
 * started (`child`), one of its markers, or the observed status the run controller writes (`status`).
 */
export type RunPart = 'record' | 'ask' | 'said' | 'child' | 'status' | (typeof PERSON_MARKS)[number] | (typeof RUN_COURSE_MARKS)[number];

/** What a write moves of the run's row besides its revision: its stamp, and whether it opens the run again. */
export type RunWriteMovesOf = { readonly stamp: boolean; readonly opens: boolean };

/** Whether `part` is the observed status the run controller writes. */
const isStatus = (part: RunPart) => part === 'status';

const runWriteMovesSpec = spec<(part: RunPart) => RunWriteMovesOf>({
  ensures: {
    statusMovesNoStamp: {
      description:
        "The observed status the run controller writes leaves the run's stamp where it was, so its own write never sends the run round again",
      condition: ({ input: [part], output }) => !isStatus(part) || !output.stamp,
    },
    everyInputMovesTheStamp: {
      description:
        "Every write of an input a pass reads of the run — its record, an ask, a word said, a child's claim, any marker — moves its stamp",
      condition: ({ input: [part], output }) => isStatus(part) || output.stamp,
    },
    opensExactlyWithTheStamp: {
      description: 'A write opens the run again exactly when it moves its stamp, so a run closed comes back by any write a pass would read',
      condition: ({ output }) => output.opens === output.stamp,
    },
  },
});

/** `runWriteMoves`' type, which `src/run-status/run-row.ts` takes and the Run door asks of each write it makes of a run's row. */
export type RunWriteMoves = Implementation<typeof runWriteMovesSpec>;
