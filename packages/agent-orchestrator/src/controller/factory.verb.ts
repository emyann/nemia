/**
 * The factory controller: it owns the Factories made from a template, and brings each to its template (`reconcileOnce`, in
 * `factory/applied/applied.verb.ts`). It writes a factory's base, its tree and its status: `observedGeneration` and the conditions
 * `Applied` and `ConflictsPending`. It wakes on a write of `/registry/factories/` or `/registry/applied/`, and its backstop is 5 seconds,
 * which no caller shortens: a template edited on disk or another process's write is read by the backstop alone.
 *
 * A verb: run by `up` (`daemon/up.verb.ts`).
 */
import { Cause, Effect, type Duration } from 'effect';
import { reconcileOnce } from '../factory/applied/applied.verb.ts';
import { APPLIED_PREFIX, FACTORIES_PREFIX } from '../factory/door/index.ts';
import { paced } from '../forget/prune/free.verb.ts';

/** The controller's backstop, which no caller shortens. */
const RECONCILE_EVERY: Duration.Input = '5 seconds';

/**
 * The controller, for as long as it runs: a pass on a write of its kinds, and each `RECONCILE_EVERY` (`paced`); a pass that fails is a
 * warning, and the next is tried a pass later.
 */
export const factoryController = () => {
  const pass = Effect.suspend(() => reconcileOnce()).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`The factories could not be reconciled this pass: ${Cause.pretty(cause)}`)),
  );
  return paced(() => pass, { every: RECONCILE_EVERY, wakes: { under: [FACTORIES_PREFIX, APPLIED_PREFIX] } });
};
