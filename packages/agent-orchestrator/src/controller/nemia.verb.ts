/**
 * The Nemia controller (the keeper): it owns Nemia's session against the bindings that name her and her chat. Each beat (`keepBeat`, in
 * `nemia/keep.verb.ts`) it writes her task, her subscription and her record `session.json`, and where the beat fails, the record of why
 * (`unkept.json`) and, once, a line of the feed. It wakes on the person's chat words, a binding
 * and a subscription written, and its backstop is `KEEP_DEFAULTS.every`, 5 seconds.
 *
 * A verb: it reaches the runtime through the client, by `keepBeat`; run by `up` (`daemon/up.verb.ts`).
 */
import { Cause, Duration, Effect } from 'effect';
import { CHAT_WRITTEN } from '../chat/chat.verb.ts';
import { BINDINGS_PREFIXES } from '../role/role.store.ts';
import { KEEP_DEFAULTS, keepBeat, type KeepOptions } from '../nemia/keep.verb.ts';
import { paced } from '../forget/prune/free.verb.ts';
import { SUBSCRIPTIONS_PREFIX } from '../subscription/subscription.store.ts';

/**
 * The keeper, for as long as it runs: a beat on a write she reads, and each `every` (`paced`); a beat that fails is a warning, and the
 * next is tried a beat later.
 * @param options The keeper's backstop (`every`) and her other paces, each one left out taken from `KEEP_DEFAULTS`.
 */
export const nemiaController = (options: Partial<KeepOptions> = {}) => {
  const o = { ...KEEP_DEFAULTS, ...options };
  const restAfterMs = Duration.toMillis(Duration.fromInputUnsafe(o.restAfter));
  const beat = Effect.suspend(() => keepBeat(restAfterMs)).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`Nemia could not be kept this beat: ${Cause.pretty(cause)}`)),
  );
  return paced(() => beat, { every: o.every, wakes: { under: [CHAT_WRITTEN, ...BINDINGS_PREFIXES, SUBSCRIPTIONS_PREFIX] } });
};
