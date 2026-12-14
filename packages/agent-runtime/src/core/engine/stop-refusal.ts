/** Why a stop is refused, read by the stop (`filing.ts`, `requestStop`) and its contract (`contracts/stop.contract.ts`). */
import { REFUSAL_REASONS } from '../../core/refusal-reasons.ts';
import { Schema } from 'effect';
import { lifecycleOf, type State } from '../domain.ts';
import { verbMove } from '../verbs.ts';
import { unknownTask } from '../text.ts';
import { REFUSED_IN } from './verb-refusal.ts';

/** A stop the runtime would not journal, and why, in words that say what to do instead. Nothing was written. */
export class StopRefused extends Schema.TaggedError<StopRefused>()('StopRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * Why `requestStop` would not journal a stop, or `undefined`: a task it has no record of, and one the lifecycle does not take a
 * stop in (`verbMove`) — one that has settled, and one asked to stop already, whose next pass stops what runs and settles it.
 * Off the record alone, so it costs no registry call.
 * @param taskId The task's id, named in the words of a refusal.
 * @param state The task's fold, or undefined where the runtime has no record of it.
 */
export const stopRefusalOf = (taskId: string, state: State | undefined) => {
  if (!state) return { reason: 'UnknownTask', message: unknownTask(taskId) } as const;
  const moved = verbMove('requestStop', lifecycleOf(state));
  return 'refused' in moved
    ? ({ reason: 'WrongState', message: REFUSED_IN[moved.refused.state](taskId, state, 'requestStop') } as const)
    : undefined;
};
