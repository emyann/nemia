/**
 * The factory controller: it owns the Factories made from a template, and brings each to its template (`reconcileOnce`, in
 * `factory/applied/applied.verb.ts`). It writes a factory's base, its tree and its status: `observedGeneration` and the conditions
 * `Applied` and `ConflictsPending`. Its pace is 5 seconds, which no caller shortens.
 *
 * A verb: run by `up` (`daemon/up.verb.ts`).
 */
import { Cause, Effect, type Duration } from 'effect';
import { reconcileOnce } from '../factory/applied/applied.verb.ts';

/** The controller's pace, which no caller shortens. */
export const RECONCILE_EVERY: Duration.Input = '5 seconds';

/**
 * The controller, for as long as it runs: a pass each `RECONCILE_EVERY`; a pass that fails is a warning, and the next is tried a pass
 * later.
 */
export const factoryController = () => {
  const pass = Effect.suspend(() => reconcileOnce()).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`The factories could not be reconciled this pass: ${Cause.pretty(cause)}`)),
  );
  return Effect.forever(pass.pipe(Effect.andThen(Effect.sleep(RECONCILE_EVERY))));
};
