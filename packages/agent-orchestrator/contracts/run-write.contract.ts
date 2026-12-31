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
 * - `active_ms` is when the run was last active, what its teardown's delay is counted from (`run-teardown.contract.ts`): it moves with
 *   what the run does or a person asks of it, and never with what tears it down (`pruned`, `letGo`, `teardown`), a duty asked or
 *   answered (`duty`), what is observed of it (`status`) or how it is filed (`labels`), or a run would never come due.
 *
 * What the teardown sweep found of the run (`teardown`) is an observation too, and so are the files its steps left, as a listing wrote
 * their rows (`products`): neither moves a stamp or opens anything.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A person's marks on a run: a label, a prune, an assignee put, an assignee ended. */
const PERSON_MARKS = ['labels', 'pruned', 'assignee', 'unassigned'] as const;

/**
 * The markers that move how a run goes or ends: a cancellation, a hold put or lifted, who lifted it and the holds lifted, a refresh asked,
 * its waiters released.
 */
const RUN_COURSE_MARKS = ['cancelled', 'hold', 'unheld', 'lifted', 'refresh', 'released'] as const;

/**
 * The part of a run one write changes: its record, one of its asks, a word said before a step was filed, the claim a node holds on a run it
 * started (`child`), a duty a program holds in it, asked, answered or reopened (`duty`), the tasks whose transcripts Nemia let go
 * (`letGo`), which no try continues any more, one of its markers, the observed status the run controller writes (`status`), what the
 * teardown sweep found of it (`teardown`), or the files its steps left (`products`), one write for a whole listing.
 */
export type RunPart =
  | 'record'
  | 'ask'
  | 'said'
  | 'child'
  | 'duty'
  | 'letGo'
  | 'status'
  | 'teardown'
  | 'products'
  | (typeof PERSON_MARKS)[number]
  | (typeof RUN_COURSE_MARKS)[number];

/** What a write moves of the run's row besides its revision: its stamp, whether it opens the run again, and its last activity. */
export type RunWriteMovesOf = { readonly stamp: boolean; readonly opens: boolean; readonly activity: boolean };

/** Whether `part` is what the daemon observed of the run: its status, where its teardown stands, or the files its steps left. */
const isObserved = (part: RunPart) => part === 'status' || part === 'teardown' || part === 'products';

/**
 * Whether `part` says nothing the run did or was asked: what was observed of it, its folders gone, its transcripts let go, a program's
 * duty, or its labels.
 */
const isNoActivity = (part: RunPart) => isObserved(part) || part === 'pruned' || part === 'letGo' || part === 'duty' || part === 'labels';

const runWriteMovesSpec = spec<(part: RunPart) => RunWriteMovesOf>({
  ensures: {
    whatIsObservedMovesNoStamp: {
      description:
        "What the daemon observed of a run, its status, its teardown or its files, leaves the run's stamp where it was, so its own write never sends the run round again",
      condition: ({ input: [part], output }) => !isObserved(part) || !output.stamp,
    },
    everyInputMovesTheStamp: {
      description:
        "Every write of an input a pass reads of the run — its record, an ask, a word said, a child's claim, a duty, any marker — moves its stamp",
      condition: ({ input: [part], output }) => isObserved(part) || output.stamp,
    },
    opensExactlyWithTheStamp: {
      description: 'A write opens the run again exactly when it moves its stamp, so a run closed comes back by any write a pass would read',
      condition: ({ output }) => output.opens === output.stamp,
    },
    tearingDownIsNoActivity: {
      description:
        "A run's last activity moves with every write but what tears it down, a duty's, what is observed of it and its labels, so its delay runs out",
      condition: ({ input: [part], output }) => output.activity === !isNoActivity(part),
    },
  },
});

/** `runWriteMoves`' type, which `src/run-status/run-row.ts` takes and the Run door asks of each write it makes of a run's row. */
export type RunWriteMoves = Implementation<typeof runWriteMovesSpec>;
