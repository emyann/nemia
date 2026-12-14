/** The refusal of the engine's `ended` stream: a session's end could not be listened for. */
import { REFUSAL_REASONS } from '../../core/refusal-reasons.ts';
import { Schema } from 'effect';

/**
 * The stream of ended sessions could not listen: another process already does on this store's socket, or the socket's path cannot be
 * listened on. `message` names the path and the fix. Nothing is lost: `look` finds every end the stream would have said.
 */
export class EndedRefused extends Schema.TaggedError<EndedRefused>()('EndedRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}
