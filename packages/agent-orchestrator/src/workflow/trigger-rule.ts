/**
 * Why a step may not say `triggerRule:`, judged where a folder's steps are checked together (contracts/trigger-rule.contract.ts), and the
 * words of each refusal, which say the fix. Pure.
 */
import type { TriggerRuleRefusal, TriggerRuleRefused } from '../../contracts/trigger-rule.contract.ts';

/**
 * Why the key is refused on a step, or null where it is taken.
 * @param step What the refusal reads of the step.
 */
export const triggerRuleRefused: TriggerRuleRefusal = (step) => {
  if (step.resumes) return 'resumes';
  if (step.routed) return 'routed';
  if (step.inLoop) return 'inLoop';
  return step.waitsOnSeveral ? null : 'fewParents';
};

/** What each refusal says after the step's name. */
const WORDS: Readonly<Record<TriggerRuleRefused, string>> = {
  fewParents:
    '`triggerRule:` runs a step on those of several that finished, and it waits on fewer than two. List them in `after:`, or delete the `triggerRule:` line.',
  resumes:
    '`triggerRule:` lets a step run without one before it, and `resume:` needs the session of one of them. Delete the `resume:` line or the `triggerRule:` line.',
  routed:
    '`triggerRule:` lets a step run without one before it, and a condition starts this one by its answer. Put the key on a step no route starts, or delete the `triggerRule:` line.',
  inLoop:
    '`triggerRule:` settles what a step runs without once it is filed, and a round of the loop it is in would file it again. Move it out of the loop, or delete the `triggerRule:` line.',
};

/**
 * A refusal of the key in a sentence that says the fix.
 * @param step The step's name.
 * @param refused Why the key is refused.
 */
export const triggerRuleWords = (step: string, refused: TriggerRuleRefused) => `${step}: ${WORDS[refused]}`;
