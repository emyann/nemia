/** What a refusal of a workflow's routing answers: the step and the key of its file to mend, beside the words. Pure. */
import type { NodeKey } from '../step/step.ts';

/**
 * A refusal of a workflow's routing, at the line that mends it.
 * @param step The step whose file is to mend.
 * @param key The key of that file to mend, or undefined where the step as a whole is refused (its name).
 * @param message The words that say what is wrong and the fix.
 */
export const refusedAt = (step: string, key: NodeKey | undefined, message: string) => ({ step, key, message });
