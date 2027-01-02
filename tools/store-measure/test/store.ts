import { Effect } from 'effect';
import { taskStoreOps } from 'agent-orchestrator/testing';

/**
 * What the measures take of the orchestrator's testing entry, which only a file under a `test/` folder or a test imports
 * (`packages/agent-orchestrator/test/contract.test.ts`): the frozen steps a seeded run names, the Run door at a root, read at once,
 * a factory filed through its door, the runtime's tasks as the store's rows hold them, the sweep that takes the sizes of what runs leave,
 * and a pack of their journals, made and read.
 */
export {
  createFactoryAt,
  diskOnce,
  freshDiskMemory,
  journalsPackedAt,
  journalsOfPack,
  keepSteps,
  packBytesOf,
  recordRecentPass,
  runsNow,
  taskEntriesWritten,
  taskRowsCounted,
  taskStoreOps,
} from 'agent-orchestrator/testing';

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

/**
 * The tasks of the factories' programs (filed on the harness `program`) forgotten in the copy `wf`: the ids it forgot. The copy leaves
 * their run files out (`LEFT_OUT`), so a daemon on it would take each for lost and start it again with what the real store filed it with:
 * the real api's url, and a token the real api takes.
 * @param wf The copy of the workflows' store, never the store itself.
 */
export async function programsForgotten(wf: string) {
  const programs: string[] = [];
  for (const id of (await taskIdsIn(wf)).filter((task) => task.startsWith('program-'))) {
    const [filed] = (await entriesIn(wf, id)) as (Entry & { readonly harness?: string })[];
    if (filed?.harness === 'program') programs.push(id);
  }
  if (programs.length === 0) return programs;
  const { forget } = taskStoreOps(wf);
  if (forget === undefined) throw new Error("the store's journal no longer forgets a task: read taskStoreOps in runtime-client.ts");
  await Effect.runPromise(forget(programs));
  return programs;
}
