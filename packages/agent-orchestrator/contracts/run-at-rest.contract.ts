/**
 * Whether what a pass read of a run may be kept across passes while the run's stamp holds (agent-orchestrator,
 * src/run-ending/run-ending.ts, `keptAtRest`): a run another waits on (`parentRead`), and a run the cap on runs in flight judged
 * (`slotsOf`). The stamp (`runs.stamp_revision`, `run-write.contract.ts`) moves with every input a pass reads of the run's row — its
 * record, an ask, a marker — but not with its tasks' journals, which the engine writes, nor with its workflow folder. So a read is kept
 * only where neither can move it: the run has ended (`runEnded`, `run-ending.contract.ts`), no task of it is in flight, nothing of it is
 * due to be filed, and its steps were read. Anything that sends such a run on — a person's retry, a release, a cancellation — writes its
 * row, moves its stamp, and the next pass reads it afresh.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RunEnding } from './run-ending.contract.ts';

/** What a pass read of a run that decides whether the read is kept across passes. */
export type RunRead = {
  /** The store has the run's row, so it has a stamp to key the read on. */
  readonly known: boolean;
  /** Its steps did not read (an unfrozen folder, or the steps it froze), so its status was not read: the folder may come back. */
  readonly unread: boolean;
  /**
   * How the run stands to its end (`runEndingOf`), off its status as the pass worked it out (`assess`) or off its record alone for a
   * cancelled run; null where it was not read.
   */
  readonly ending: RunEnding | null;
  /** A task of it the read viewed is pending or running: its journal still moves, and its stamp does not with it. */
  readonly inFlight: boolean;
  /** Something of it the pass would file: a step ready, a node to send, a check, a try or a round due, or a step waiting on the pause. */
  readonly due: boolean;
};

/** Whether `ending` is a run that has ended, broken or over. */
const ended = (ending: RunEnding | null) => ending === 'broken' || ending === 'over';

const keptAtRestSpec = spec<(read: RunRead) => boolean>({
  ensures: {
    unknownIsReadAgain: {
      description: 'A run the store has no row for is read again on every pass: there is no stamp to keep it by',
      condition: ({ input: [r], output }) => r.known || !output,
    },
    unreadIsReadAgain: {
      description: 'A run whose steps did not read is read again on every pass, since its folder may come back without a write to its row',
      condition: ({ input: [r], output }) => !r.unread || !output,
    },
    goingIsReadAgain: {
      description: 'A run that has not ended — running, at a gate, waiting on a person — or whose ending was not read is read again',
      condition: ({ input: [r], output }) => ended(r.ending) || !output,
    },
    inFlightIsReadAgain: {
      description: 'A run with a task in flight is read again, since its journal moves while its stamp does not',
      condition: ({ input: [r], output }) => !r.inFlight || !output,
    },
    dueIsReadAgain: {
      description: 'A run with something due to be filed is read again, since the pass that files it reads it then',
      condition: ({ input: [r], output }) => !r.due || !output,
    },
    endedAtRestIsKept: {
      description: 'A run the store has that has ended, its steps read, no task in flight and nothing due, is kept while its stamp holds',
      condition: ({ input: [r], output }) => !(r.known && !r.unread && ended(r.ending) && !r.inFlight && !r.due) || output,
    },
  },
});

/** `keptAtRest`'s type, which `src/run-ending/run-ending.ts` takes: it then imports nothing of tsverify. */
export type KeptAtRest = Implementation<typeof keptAtRestSpec>;
