import { Effect } from 'effect';
import { taskStoreOps } from 'agent-orchestrator/testing';

/**
 * What the measures take of the orchestrator's testing entry, which only a file under a `test/` folder or a test imports
 * (`packages/agent-orchestrator/test/contract.test.ts`): the frozen steps a seeded run names, the Run door at a root, read at once,
 * and the runtime's tasks as the store's rows hold them.
 */
export { keepSteps, runsNow, taskEntriesWritten, taskRowsCounted, taskStoreOps } from 'agent-orchestrator/testing';

/**
 * The ids of the tasks the workflows' store `wf` holds, in order. Awaited, never run at once (`Effect.runSync`): a daemon in this process
 * gives the event loop up in the middle of a read or a transaction, with the store's one connection held, and this read then waits for it.
 * @param wf The workflows' store.
 */
export const taskIdsIn = (wf: string) => Effect.runPromise(taskStoreOps(wf).list);

/** An entry of a task's journal as far as a measure reads it: what happened, and when. */
export type Entry = { readonly kind: string; readonly at: string };

/**
 * The entries of the task `task` in the workflows' store `wf`, in order, none for a task with no row; awaited, as `taskIdsIn` is.
 * @param wf The workflows' store.
 * @param task The task.
 */
export const entriesIn = async (wf: string, task: string) => (await Effect.runPromise(taskStoreOps(wf).read(task))) as Entry[];
