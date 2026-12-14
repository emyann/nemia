/**
 * Why the Task door refuses an append (`append-refusal.ts`), a list and its word, read by the door and its contract
 * (`contracts/journal.contract.ts`).
 */
import type { AppendRefusalReason } from '../../../contracts/journal.contract.ts';

export type { AppendRefusalReason };

/** Why the door refuses an append, a closed set: the words of `JournalError.reason`. */
export const APPEND_REFUSALS = [
  'MalformedId',
  'FiledTwice',
  'NotFiled',
  'AttemptOutOfOrder',
] as const satisfies readonly AppendRefusalReason[];
