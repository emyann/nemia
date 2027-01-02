/**
 * What the recent passes of the tick cost (`PassesRead`), read off the store's rows (`recentPasses`), as the daemon read's
 * `passes` part answers them (`GET /api/daemon?include=passes`, `nemia daemon --include passes`).
 */
import { LAST_TAKES } from 'objects';
import { Effect, Schema } from 'effect';
import { tried } from '../runtime-client.ts';
import { Invalid } from '../refusal/refusal.ts';
import type { Args } from '../command/command.ts';
import { passesRead } from './meter.ts';
import { recentPasses } from './passes.store.ts';
import { StoreRoot } from '../config/root.store.ts';

/** A text argument's value, or undefined where it was not given. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/**
 * How many of the recent passes `args` asks for: every one kept with no `--last`. Refuses as `Invalid` a `--last` that is not a whole
 * number from 1.
 * @param args The command's arguments, `last` among them as the text given.
 */
const lastOf = (args: Args) => {
  const last = textOf(args, 'last');
  if (last === undefined) return Infinity;
  const n = /^\d+$/.test(last) ? Number(last) : 0;
  if (n < 1)
    throw new Invalid({
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.last' }] },
      message: `${LAST_TAKES}, not ${JSON.stringify(last)}.`,
    });
  return n;
};

/**
 * The recent passes `args` asks for, oldest first, and of them the histogram, the parts and the summary.
 * @param home The store's root folder.
 * @param args The command's arguments, `last` among them as the text given.
 */
export const passesOf = Effect.fn('passesOf')(function* (home: string, args: Args) {
  const n = yield* tried(() => lastOf(args));
  const recent = yield* recentPasses(home);
  return passesRead(Number.isFinite(n) ? recent.slice(-n) : recent);
});

/** What the passes read takes: `--last`, as the text given. */
export const PassesInput = Schema.Struct({ last: Schema.optionalKey(Schema.String) });
export type PassesInput = typeof PassesInput.Type;

/**
 * The recent passes, a histogram of their times and where it went, phase by phase: the last `input.last` of them where given.
 * @param input The read's input, `last` among them as the text given.
 */
export const passesNow = (input: PassesInput) => Effect.flatMap(StoreRoot, (home) => passesOf(home, input));
