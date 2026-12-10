/**
 * The daemon's sweep of frozen content (`frozenSweep`, the loop it forks; `frozenSweepOnce`, one pass): what no run names any more is
 * removed, as the Frozen door's `pruned` decides and does. Woken when a run is deleted (`nemia delete runs` marks the run forgotten before
 * it removes the record and lifts the mark after, so the lift wakes a pass that finds the record gone), and again after
 * `FROZEN_SWEEP_EVERY`, the backstop for a run deleted by another process. A verb: it reads the store afresh on every pass and carries
 * nothing a restart must not lose. A home it removes has its trust taken back with it (`untrustFrozenHomes`).
 */
import { Clock, Duration, Effect } from 'effect';
import { paced } from '../forget/prune/free.verb.ts';
import { RUN_FORGETTING_PREFIX } from '../runs/run-keys.ts';
import { StoreRoot } from '../config/root.store.ts';
import { untrustFrozenHomes } from '../trust/home.verb.ts';
import { FrozenDoor } from './frozen.store.ts';

/** The sweep's backstop: content no run names goes within this of the delete of its last run, once past its grace. */
export const FROZEN_SWEEP_EVERY = '10 minutes' satisfies Duration.Input;

/** One pass: the content no run names and past its grace removed, said once when something went; the digests removed. */
export const frozenSweepOnce = Effect.fn('frozenSweepOnce')(function* () {
  const door = yield* FrozenDoor;
  const gone = yield* door.frozen.pruned(yield* Clock.currentTimeMillis);
  if (gone.length > 0) yield* Effect.logInfo(`removed ${gone.length} frozen folders no run names`);
  const kept = gone.length > 0 ? untrustFrozenHomes(yield* StoreRoot, gone) : undefined;
  if (kept !== undefined)
    yield* Effect.logWarning(
      `a removed frozen folder is still trusted by a harness: ${kept}. Remove its record from the harness's file by hand.`,
    );
  return gone;
});

/** The sweep for as long as the daemon runs: a pass woken by a run's deletion and again after `FROZEN_SWEEP_EVERY` (`paced`). */
export const frozenSweep = () =>
  paced(() => frozenSweepOnce(), {
    every: FROZEN_SWEEP_EVERY,
    wakes: { under: [RUN_FORGETTING_PREFIX] },
    words: 'The frozen content no run names could not be removed this sweep',
  });
