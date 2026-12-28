/**
 * What an act of a person on a step does with the questions it leaves unanswered (`leftUnanswered`): an approval is refused for them, since
 * nothing after it asks them again, and any other act is taken and names them. `answerRefusal` judges the answers that were given. Pure.
 */
import type { LeftUnanswered } from '../../contracts/left-unanswered.contract.ts';

/**
 * What becomes of the questions a step asks where a person acts on it.
 * @param act What the person does.
 * @param asked The titles of the questions the step's current closeout asks, in the order asked.
 * @param answered Whether they are answered, by this act or by an approval of this try that stands.
 */
export const leftUnanswered: LeftUnanswered = (act, asked, answered) => {
  if (asked.length === 0 || answered || act === 'recheck') return { kind: 'none' };
  return { kind: act === 'approve' ? 'refused' : 'left', titles: asked };
};
