/** What a read of a session's transcript says of a record that is not there (`transcriptGone`), proved by its contract. */
import type { TranscriptGoneOf } from '../../contracts/transcript-gone.contract.ts';

/**
 * Why an ended session has no record to read, or nothing where there is one or may be one yet.
 * @param read The read's facts: whether a record was found, whether the attempt ended under an id, and whether its task let its records go.
 */
export const transcriptGone: TranscriptGoneOf = ({ found, ended, letGo }) => {
  if (found || !ended) return undefined;
  return letGo ? 'removed' : 'missing';
};
