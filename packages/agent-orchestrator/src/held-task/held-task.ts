/**
 * What a pass does with each task a step filed held open (`heldTaskAct`, `contracts/held-task.contract.ts`), and the session tasks it asks
 * that of (`heldTasksOf`). Pure.
 */
import type { HeldTaskActOf } from '../../contracts/held-task.contract.ts';
import type { StepRecord } from '../record/record.ts';

/**
 * What a pass does with one task held open: left while it waits for no word, closed once its step has left it behind, and otherwise, the
 * step's own, left exactly while a person's word is awaited.
 * @param held The task, the one its step stands on, whether it waits, and whether a word is what moves the step.
 */
export const heldTaskAct: HeldTaskActOf = (held) =>
  held.waits && (held.task !== held.current || !held.wordAwaited) ? 'close' : 'leave';

/**
 * Each session task a step has filed, once: its current one, then each earlier try's. A task a person answered is the try behind and the
 * step's own under one id, so it is listed as the step's own alone.
 * @param record The step's record.
 */
export const heldTasksOf = (record: Pick<StepRecord, 'taskId' | 'tries'>) =>
  [...new Set([record.taskId, ...(record.tries ?? []).map((t) => t.taskId)])].filter((id) => id !== null);
