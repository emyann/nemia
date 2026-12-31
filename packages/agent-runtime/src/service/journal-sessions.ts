/** The sessions a task's journal says it ran and continued, as a harness is asked about them. */
import { nameFor } from '../core/index.ts';
import type { JournalKept } from '../core/engine/index.ts';
import type { SessionAsked } from '../harness/index.ts';

/** The harness that answers for a task filed on `harness`, or on none; undefined for one the engine does not have. */
export type HarnessNamed = (harness?: string) => string | undefined;

/**
 * Each session of `task` a harness is asked about: one an attempt, by its name and its id where the journal says it, with the harness
 * folder the task was handed. The sessions the task continued are said on the first; a task that has made no attempt yet and continues one
 * is asked under the name its first would have.
 * @param task What the store read of the task's journal.
 */
export const sessionsOfJournal = (task: JournalKept) => {
  const { continued, harnessFolder } = task;
  const attempts = task.attempts.length || !continued ? task.attempts : [{ n: 1 }];
  return attempts.map((a: JournalKept['attempts'][number], i) => ({
    name: nameFor(task.taskId, a.n),
    ...(a.nativeId ? { nativeId: a.nativeId } : {}),
    ...(harnessFolder === undefined ? {} : { harnessFolder }),
    ...(i === 0 && continued ? { continued } : {}),
  })) satisfies SessionAsked[];
};

/**
 * The ids of the sessions `task` names, those it ran and those it continued, each with the name it is asked under.
 * @param task What the store read of the task's journal.
 */
export const namesById = (task: JournalKept) => {
  const names = new Map<string, string>();
  for (const s of sessionsOfJournal(task) satisfies SessionAsked[])
    for (const id of [...(s.nativeId ? [s.nativeId] : []), ...(s.continued ?? [])]) if (!names.has(id)) names.set(id, s.name);
  return names;
};
