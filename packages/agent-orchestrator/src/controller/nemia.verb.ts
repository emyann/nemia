/**
 * The Nemia controller (the keeper): it owns Nemia's session against the factories' levels and her chat. Each beat (`keepOnce`, in
 * `nemia/keep.verb.ts`) it writes her task, her subscription and her record `session.json`. Its pace is `KEEP_DEFAULTS.every`,
 * 5 seconds.
 *
 * A verb: it reaches the runtime through the client, by `keepOnce`; run by `up` (`daemon/up.verb.ts`).
 */
import { Cause, Duration, Effect } from 'effect';
import { KEEP_DEFAULTS, keepOnce, type KeepOptions } from '../nemia/keep.verb.ts';

/**
 * The keeper, for as long as it runs: a beat each `every`; a beat that fails is a warning, and the next is tried a beat later.
 * @param options The keeper's pace, each one left out taken from `KEEP_DEFAULTS`.
 */
export const nemiaController = (options: Partial<KeepOptions> = {}) => {
  const o = { ...KEEP_DEFAULTS, ...options };
  const restAfterMs = Duration.toMillis(Duration.fromInputUnsafe(o.restAfter));
  const beat = Effect.suspend(() => keepOnce(restAfterMs)).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`Nemia could not be kept this beat: ${Cause.pretty(cause)}`)),
  );
  return Effect.forever(beat.pipe(Effect.andThen(Effect.sleep(o.every))));
};
