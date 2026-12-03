/**
 * The subscription controller (the deliverer): it owns the Subscriptions. Each beat it reads them again (`subscriptionsOnce`, in
 * `subscription/deliver.verb.ts`), stops a gone one and starts a new or changed one, each delivered by a fiber of its own; it writes each
 * one's delivery cursor (its status) and the words said to its task. It wakes on a write of `/registry/subscriptions/`, and its backstop is
 * `DELIVER_DEFAULTS.every`, 5 seconds.
 *
 * A verb: it reaches the runtime through the client, by the deliverers it starts; run by `up` (`daemon/up.verb.ts`).
 */
import type { StoreRoot } from '../config/root.store.ts';
import { Cause, Effect, FiberMap } from 'effect';
import { paced } from '../forget/prune/free.verb.ts';
import type { EngineService } from '../runtime-client.ts';
import { SUBSCRIPTIONS_PREFIX } from '../subscription/subscription.store.ts';
import { DELIVER_DEFAULTS, saidOnce, subscriptionsOnce, type DeliverOptions } from '../subscription/deliver.verb.ts';

/**
 * The deliverer, for as long as it runs: the subscriptions read again on a write of one and each `every` (`paced`, `subscriptionsOnce`),
 * each delivered by a fiber of its own. A read that throws is a warning, and the next is tried a beat later.
 * @param options The deliverer's pace (`every` is its backstop; `beat`, `digestCheck`, `retry`, `retryCap`); each left out takes its
 *   default.
 */
export const subscriptionController = (options: Partial<DeliverOptions> = {}) => {
  const o = { ...DELIVER_DEFAULTS, ...options };
  return Effect.scoped(
    Effect.gen(function* () {
      const fibers = yield* FiberMap.make<string>();
      const started = new Map<string, string>();
      const say = saidOnce();
      const pass = Effect.suspend(() => subscriptionsOnce(fibers, started, o, say)).pipe(
        Effect.catchCause((cause) => Effect.logWarning(`the subscriptions could not be read: ${Cause.pretty(cause)}`)),
      );
      return yield* paced(() => pass, { every: o.every, wakes: { under: [SUBSCRIPTIONS_PREFIX] } });
    }),
  ) satisfies Effect.Effect<never, never, EngineService | StoreRoot>;
};
