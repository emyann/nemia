/** Whether a harness's record of a session goes when a caller asks for it (`recordFate`), proved by its contract. */
import type { RecordFateOf } from '../../contracts/record-fate.contract.ts';

/**
 * What becomes of a record: `Remove`, or why it is left. Its place answers first, so nothing outside a handed folder goes whatever names
 * it; then a task that names it; then a doubt.
 * @param place Whose folder the record lies in.
 * @param named Whether a task the store keeps still names the session and has not let its records go.
 * @param unsure Whether a journal, or a session at work, that may name it is unread.
 */
export const recordFate: RecordFateOf = (place, named, unsure) => {
  if (place !== 'Handed') return place;
  if (named) return 'Named';
  return unsure ? 'Unsure' : 'Remove';
};
