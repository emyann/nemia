/**
 * How what a closeout's view draws stands, and whether its viewer may answer it: the one rule every part of a view is told its state by.
 */
import type { ViewStandOf } from '../../contracts/view-state.contract.ts';

export type { ViewState } from '../../contracts/view-state.contract.ts';

/**
 * The state of what is drawn and whether the viewer may answer it, proved by `contracts/view-state.contract.ts`: from the shown try and
 * whether it gave anything, the try that stands, whether that one waits for a person or was approved, whether the viewer may answer its
 * gate, and whether an answer of theirs is taken already. A thing to do is ticked while they may answer, and after the approval.
 */
export const viewStandOf: ViewStandOf = ({ given, shown, stands, waits, holder, taken, approved }) => {
  if (!given) return { state: 'pending', answer: false, tick: false };
  if (shown !== null && stands !== null && shown !== stands) return { state: 'superseded', answer: false, tick: false };
  if (!waits) return { state: 'settled', answer: false, tick: approved };
  const answer = holder === 'yes' && !taken;
  return { state: 'open', answer, tick: answer };
};
