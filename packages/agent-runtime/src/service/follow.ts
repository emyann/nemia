/** The engine's `follow` verb, and what refuses it: the session of a task's latest attempt, followed live by its harness. */
import { REFUSAL_REASONS, type RefusalReason } from '../core/refusal-reasons.ts';
import type { Harnessed } from './harnessed.ts';
import { Effect, Schema } from 'effect';
import { fold, nameFor, unknownTask, type Event, type State } from '../core/index.ts';
import type { JournalError } from '../core/engine/index.ts';
import type { Secrets } from '../harness/secret-env.ts';
import { maskedMoments, masksNow } from './masked.ts';

/** A session `follow` will not follow, and why: a task the journal has no record of, a harness that does not stream. */
export class FollowRefused extends Schema.TaggedError<FollowRefused>()('FollowRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * `follow` over the engine's journal and runners: refuses, in this order, a task the journal has no record of and a harness without
 * `follow`. Then the session of the task's latest attempt, by the name the engine chose for it, followed by its harness: its state
 * first, then each moment once and in order, until it is over, the values its task's
 * secrets have masked in each (`maskedMoments`); `undefined` before an attempt. Observes nothing.
 * @param read Reads a task's journal, by its id.
 * @param harnessOf The harness that answers for a task in a given state.
 * @param secrets What the engine gives a session's secrets by, or none.
 */
export const followVerbOf = (
  read: (taskId: string) => Effect.Effect<readonly Event[], JournalError>,
  harnessOf: (state: State) => Harnessed,
  secrets?: Secrets,
) =>
  Effect.fn('Engine.follow')(function* (taskId: string) {
    const refuse = (reason: RefusalReason, message: string) => Effect.fail(new FollowRefused({ reason, message }));
    const events = yield* read(taskId);
    if (!events.length) return yield* refuse('UnknownTask', unknownTask(taskId));
    const state = fold(taskId, events);
    const { name: harness, runner } = harnessOf(state);
    const follow = runner.follow;
    if (!follow)
      return yield* refuse(
        'Unsupported',
        `the \`${harness}\` harness does not stream its sessions: read its transcript again (\`transcript\`) for what is new.`,
      );
    const last = state.attempts.at(-1);
    return last ? maskedMoments(follow(nameFor(taskId, last.n)), () => masksNow(secrets, taskId, state)) : undefined;
  });
