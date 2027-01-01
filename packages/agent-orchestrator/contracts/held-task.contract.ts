/**
 * What a pass does with one task a step filed held open (agent-orchestrator, src/held-task/held-task.ts, `heldTaskAct`). Once its
 * session signs, a task held open waits for a person's word with nothing running, and it settles only once it is answered or closed.
 * The word can reach only the task its step stands on, so a task the step has left behind, whatever moved the step on, waits for nobody
 * and is closed: left open, it never settles and its run is never at rest.
 *
 * A try that answers a task held open is that same task's next turn, so the record names one task twice, as the try behind and as the
 * step's own: what is left behind is read off the ids, never off a task's place among the tries.
 *
 * Whether a word is awaited on the step's own task is `holdsOpen`'s (`holds-open.contract.ts`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One task a step filed, as a pass reads it. */
export type HeldTask = {
  /** The task's id. */
  readonly task: string;
  /** The id of the task its step stands on now, or null while nothing of the step is filed. */
  readonly current: string | null;
  /** The task is held open, its turn signed, and it was neither answered nor closed: the runtime says it waits for a word. */
  readonly waits: boolean;
  /** A person's word is what moves the step as it stands now. */
  readonly wordAwaited: boolean;
};

/** What the pass does with the task: `close` it, which settles it as it signed, or `leave` it as it is. */
export type HeldTaskAct = 'close' | 'leave';

const heldTaskActSpec = spec<(held: HeldTask) => HeldTaskAct>({
  ensures: {
    leavesATaskThatWaitsForNoWord: {
      description: 'A task that does not wait for a word is left as it is: one at work is never closed under its session',
      condition: ({ input: [held], output }) => held.waits || output === 'leave',
    },
    closesATaskItsStepLeftBehind: {
      description: 'A task that waits for a word and is not the one its step stands on is closed, whatever the step now waits for',
      condition: ({ input: [held], output }) => !held.waits || held.task === held.current || output === 'close',
    },
    keepsTheStepsOwnTaskExactlyWhileAWordIsAwaited: {
      description: "The step's own task that waits for a word is left open exactly while a person's word is what moves the step",
      condition: ({ input: [held], output }) => !held.waits || held.task !== held.current || (output === 'leave') === held.wordAwaited,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type HeldTaskActOf = Implementation<typeof heldTaskActSpec>;
