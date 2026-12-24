/**
 * A loop of the daemon (`paced`): a pass, then a wait for whichever comes first of a name written under what wakes it and its backstop.
 * Every controller and sweep runs on it, each naming its own wakes. A verb: it waits on a clock and on a hub, and reads no file.
 */
import { Cause, Clock, Duration, Effect, PubSub } from 'effect';
import { firstPiece } from '../piece/piece.ts';
import { StoreWrites } from './pace.store.ts';

/**
 * Why a pass that failed did: its refusal's or its defect's own message, on one line.
 * @param cause What the pass failed with.
 */
export const whyOf = (cause: Cause.Cause<unknown>) => {
  const err = Cause.squash(cause);
  return firstPiece(err instanceof Error ? err.message : String(err), '\n');
};

/** The floor between the end of one pass and the start of the next, where a loop names none. */
const PACE_FLOOR: Duration.Input = '1 second';

/**
 * What wakes a loop: a name under one of `under` and under none of `except`, published to `hub`, which is the process's `StoreWrites`
 * where it is not given.
 */
type Wakes = { readonly under: readonly string[]; readonly except?: readonly string[]; readonly hub?: PubSub.PubSub<string> };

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
