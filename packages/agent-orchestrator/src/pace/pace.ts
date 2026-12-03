/**
 * The pace of a loop: when the daemon's next pass runs, the one rule every control loop and sweep keeps, as Kubernetes' controllers keep
 * it. An event decides when a loop runs (a key the store wrote, a word the chat took); the loop then reads the current state and acts on
 * that alone, never on the event's content; and a timer, its backstop, runs it anyway, for every write no event reaches. `followFeed`
 * (`feed/feed.verb.ts`) is the same shape for a reader: it wakes on the feed's hub and keeps a beat.
 *
 * Here: the signal (`StoreWrites`, which the keyspace and the chat publish to: `writesPublished`), and the loop (`paced`), which runs a
 * pass, then waits for whichever comes first, a name under its wakes or its backstop. Pure: a process that provides no signal
 * (`storeWritesLayer`) has loops that run on their backstop alone.
 */
import { Cause, Clock, Context, Duration, Effect, Layer, PubSub } from 'effect';
import { firstPiece } from '../piece/piece.ts';

/**
 * The names of the keys the store wrote, in this process: a sliding `PubSub`, or none. None by default: a process that provides no hub
 * (`storeWritesLayer`), as `--local` and a `nemia tick` by hand do not, publishes nothing, and its loops run on their backstop. A name
 * is only that something under it was written; no loop reads more of it than its prefix.
 */
export const StoreWrites = Context.Reference<PubSub.PubSub<string> | undefined>('nemia/StoreWrites', {
  defaultValue: () => undefined,
});

/**
 * One hub for the process, made once by its layer and shut down as the layer's scope closes: sliding, so a write never waits for a loop,
 * and a loop that lags loses only names, any one of which means the same, wake.
 * @param capacity The most names the hub holds for a loop that lags, 1024 where not given.
 */
export const storeWritesLayer = (capacity = 1024) =>
  Layer.effect(StoreWrites, Effect.acquireRelease(PubSub.sliding<string>(capacity), PubSub.shutdown));

/**
 * Says that the store wrote `names`, to the loops that wake on them: nothing where the process provides no hub.
 * @param names The keys, or the prefix of the files, that were written.
 */
export const writesPublished = (names: readonly string[]) =>
  Effect.gen(function* () {
    const hub = yield* StoreWrites;
    if (hub !== undefined && names.length > 0) yield* PubSub.publishAll(hub, names);
  });

/** The floor between the end of one pass and the start of the next, where a loop names none. */
export const PACE_FLOOR: Duration.Input = '1 second';

/**
 * What wakes a loop: a name under one of `under` and under none of `except`, published to `hub`, which is the process's `StoreWrites`
 * where it is not given.
 */
export type Wakes = { readonly under: readonly string[]; readonly except?: readonly string[]; readonly hub?: PubSub.PubSub<string> };

/**
 * A loop's pace: its backstop (`every`) and the floor between two passes (`floor`, `PACE_FLOOR` where not given); what wakes it
 * (`wakes`, nothing where not given: the backstop alone); whether the pass that answered `answered` is followed at once, after the
 * floor (`again`); what each good pass is handed to (`done`) and each failed one (`failed`); and its words (`words`), which make a
 * failed pass a warning said once while its reason stands, the loop going on: without them a failure ends the loop.
 */
export type Pace<A> = {
  readonly every: Duration.Input;
  readonly floor?: Duration.Input;
  readonly wakes?: Wakes;
  readonly again?: (answered: A) => boolean;
  readonly words?: string;
  readonly done?: (answered: A) => void;
  readonly failed?: () => void;
};

/** Why a pass that failed did: its refusal's or its defect's own message, on one line. */
const whyOf = (cause: Cause.Cause<unknown>) => {
  const err = Cause.squash(cause);
  return firstPiece(err instanceof Error ? err.message : String(err), '\n');
};

/** Most names one drain takes: more than any hub holds. */
const DRAINED = 1_000_000;

/**
 * A loop for as long as it runs: `once()` is a pass; then it waits for the first of a name under `pace.wakes` and its backstop
 * (`pace.every`), and passes again. It subscribes before its first pass, so a name written during a pass is not lost: it wakes the next
 * wait at once. A wake rests whatever is left of the floor since the pass ended; a burst of names is one pass, since each one queued is
 * taken before the pass starts; and a pass that `pace.again` says moved something is followed after the floor, with no name. A name's
 * content is never read but to match its prefix, and a pass reads the store afresh: the event decides when, the level what.
 * @param once The pass, run anew each time round.
 * @param pace The backstop, the floor, what wakes it and what is done with each pass (`Pace`).
 */
export const paced = <A, E, R>(once: () => Effect.Effect<A, E, R>, pace: Pace<A>) =>
  Effect.scoped(
    Effect.gen(function* () {
      const floor = Duration.fromInputUnsafe(pace.floor ?? PACE_FLOOR);
      const wakes = pace.wakes;
      const hub = wakes === undefined ? undefined : (wakes.hub ?? (yield* StoreWrites));
      const queue = hub === undefined ? undefined : yield* PubSub.subscribe(hub);
      const matches = (name: string) =>
        wakes !== undefined && wakes.under.some((p) => name.startsWith(p)) && !(wakes.except ?? []).some((p) => name.startsWith(p));
      const woken =
        queue === undefined
          ? Effect.never
          : Effect.gen(function* () {
              for (;;) if (matches(yield* PubSub.take(queue))) return 'wake' as const;
            });
      let said: string | undefined;
      const pass = Effect.suspend(once).pipe(
        Effect.map((answered) => {
          said = undefined;
          pace.done?.(answered);
          return pace.again?.(answered) ?? false;
        }),
      );
      const guarded =
        pace.words === undefined
          ? pass
          : pass.pipe(
              Effect.catchCause((cause) => {
                pace.failed?.();
                const why = whyOf(cause);
                if (why === said) return Effect.succeed(false);
                said = why;
                return Effect.as(Effect.logWarning(`${pace.words}: ${why}`), false);
              }),
            );
      return yield* Effect.forever(
        Effect.gen(function* () {
          if (queue !== undefined) yield* PubSub.takeBetween(queue, 0, DRAINED);
          const moved = yield* guarded;
          const ended = yield* Clock.currentTimeMillis;
          if (moved) return yield* Effect.sleep(floor);
          const first = yield* Effect.raceFirst(Effect.as(Effect.sleep(pace.every), 'timer' as const), woken);
          if (first === 'timer') return;
          const left = Duration.toMillis(floor) - ((yield* Clock.currentTimeMillis) - ended);
          if (left > 0) yield* Effect.sleep(left);
        }),
      );
    }),
  );
