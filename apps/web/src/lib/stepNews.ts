/** What the message of a step's try says beyond the state the step is drawn in, and where the try shown stands. Pure. */
import type { StepReason } from 'objects';
import { atCurrentTry, shownMessageOf, shownTryOf, type StepView } from './runView.ts';
import type { PartHead } from './stepPart.ts';
import { stepState } from './status.ts';
import { stateWordsOf } from './words.ts';

/**
 * Words opening a sentence: their first letter a capital.
 * @param words The words.
 */
export const sentenceOf = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * Where the try shown stands, its state and its word: the step's own at its current try, and an earlier try's by its own codes.
 * @param step The step, as the run's view has it.
 * @param head Its part's head, for its state now.
 */
export const standOf = (step: StepView, head: Pick<PartHead, 'state' | 'word'>) => {
  const earlier = atCurrentTry(step) === step ? undefined : shownTryOf(step);
  if (earlier === undefined) return { state: head.state, word: head.word, now: true };
  const state = stepState(earlier, false, false);
  return { state, word: stateWordsOf(state, earlier.on, false).rail, now: false };
};

/** The reasons whose message only names the state: a session that runs, and a step under its checks, whose word says more. */
const AGAIN: ReadonlySet<StepReason> = new Set(['Running', 'Checking']);

/**
 * The message the try shown is served with, as a sentence; null where it only says its state again, as "skipped" and
 * "running (working)" do.
 * @param step The step, as the run's view has it.
 * @param head Its part's head, for its state now.
 */
export function newsOf(step: StepView, head: Pick<PartHead, 'state' | 'word'>) {
  const message = shownMessageOf(step);
  const { state, word } = standOf(step, head);
  const again = AGAIN.has((shownTryOf(step) ?? step).reason) || message === state || message === word;
  return message === '' || again ? null : sentenceOf(message);
}
