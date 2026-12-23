/**
 * Whether a run leaves the run controller's working set after its reconcile (agent-orchestrator, src/tick/working-set.verb.ts,
 * `leavesWorkingSet`): the runs the daemon holds in memory, reconciles on its backstop and hands the step across runs. A run leaves once
 * it is finished and nothing more is owed of it: its observed status written and its last words said on the feed. What it still holds on
 * disk keeps it here no longer: its teardown waits on its row, and the sweep reads it there (`run-teardown.contract.ts`). Its
 * tries' and checks' rows are written by the pass that reads each settle, so no stats are owed after it. Its row is then closed, so a
 * start reads it no more, and it comes back only by a write that names it (`run-of-key.contract.ts`).
 *
 * A status is always owed: the run controller writes every run's observed status, whether or
 * not its process serves, since the lists of every serving process answer from those records alone.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the reconcile read of a run that decides whether it leaves the working set. */
export type Leaving = {
  /** The run has ended: succeeded, failed or cancelled, with no task of it in flight and nothing due. */
  readonly finished: boolean;
  /** Its observed status (the status columns of its row) is written as finished. */
  readonly statusSettled: boolean;
  /** The feed has said its last words. */
  readonly feedSaid: boolean;
};

const leavesWorkingSetSpec = spec<(run: Leaving) => boolean>({
  ensures: {
    unfinishedStays: {
      description: 'A run not finished stays in the working set',
      condition: ({ input: [r], output }) => (r.finished ? true : !output),
    },
    statusBeforeLeaving: {
      description: 'A run whose observed status is not yet written stays, so the lists read its end',
      condition: ({ input: [r], output }) => (r.statusSettled ? true : !output),
    },
    feedBeforeLeaving: {
      description: 'A run whose last words the feed has not said stays, so the feed says its end',
      condition: ({ input: [r], output }) => (r.feedSaid ? true : !output),
    },
    settledLeaves: {
      description: 'A finished run owed nothing more leaves the working set',
      condition: ({ input: [r], output }) => (r.finished && r.statusSettled && r.feedSaid ? output : true),
    },
  },
});

/** `leavesWorkingSet`'s type, which `src/tick/working-set.verb.ts` takes. */
export type LeavesWorkingSet = Implementation<typeof leavesWorkingSetSpec>;
