/**
 * What a pass does with each task a step filed held open (`heldTaskAct`, `contracts/held-task.contract.ts`), the session tasks it asks
 * that of (`heldTasksOf`), and what the record says of one its step left behind before it is closed (`setAsideTold`). Pure.
 */
import type { HeldTaskActOf } from '../../contracts/held-task.contract.ts';
import type { StepRecord } from '../record/record.ts';
import type { EarlierTry } from '../retry/index.ts';

/**
 * What a pass does with one task held open: left while it waits for no word, closed once its step has left it behind, and otherwise, the
 * step's own, left exactly while a person's word is awaited.
 * @param held The task, the one its step stands on, whether it waits, and whether a word is what moves the step.
 */
export const heldTaskAct: HeldTaskActOf = (held) => (held.waits && (held.task !== held.current || !held.wordAwaited) ? 'close' : 'leave');

/**
 * Each session task a step has filed, once: its current one, then each earlier try's. A task a person answered is the try behind and the
 * step's own under one id, so it is listed as the step's own alone.
 * @param record The step's record.
 */
export const heldTasksOf = (record: Pick<StepRecord, 'taskId' | 'tries'>) =>
  [...new Set([record.taskId, ...(record.tries ?? []).map((t) => t.taskId)])].filter((id) => id !== null);

/** Why the step went on without a word on the try, by what replaced it. */
const wentOn = (cause: EarlierTry['cause']) => {
  if (cause === 'merge') return 'the work was sent back';
  if (cause === 'round') return 'the loop went round again';
  return 'the step went on to another try';
};

/**
 * The step's tries with the one `task` last ran as told as set aside, at `at` and with why, or undefined where the record says so already.
 * A task answered is several tries under one id, and the last of them is the one that waited.
 * @param record The step's record.
 * @param task The id of the task the step has left behind.
 * @param at When the pass read it waiting.
 */
export const setAsideTold = (record: Pick<StepRecord, 'tries'>, task: string, at: string) => {
  const tries = record.tries ?? [];
  const last = tries.map((t) => t.taskId).lastIndexOf(task);
  const left = tries[last];
  if (left === undefined || left.setAside !== undefined) return undefined;
  const message = `set aside, never answered: ${wentOn(left.cause)} while it waited for a word`;
  return tries.map((t, i) => (i === last ? { ...left, setAside: { at, message } } : t));
};
