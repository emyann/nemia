/**
 * How what a closeout's view draws stands, and whether its viewer may answer it: the one rule every part of a view is told its state by.
 */
import type { ViewStandOf } from '../../contracts/view-state.contract.ts';

export type { ViewState } from '../../contracts/view-state.contract.ts';

/**
 * The state of what is drawn and whether the viewer may answer it, proved by `contracts/view-state.contract.ts`.
 * @param facts The shown try and whether it gave anything, the try that stands, whether that one waits for a person, and whether the
 *   viewer may answer its gate.
 */
export const viewStandOf: ViewStandOf = ({ given, shown, stands, waits, holder }) => {
  if (!given) return { state: 'pending', answer: false };
  if (shown !== null && stands !== null && shown !== stands) return { state: 'superseded', answer: false };
  return waits ? { state: 'open', answer: holder === 'yes' } : { state: 'settled', answer: false };
};
