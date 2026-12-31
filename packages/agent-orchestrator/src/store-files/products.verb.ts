/**
 * The sweep that lists the files steps left (`productSweep`, the loop the daemon forks; `productsOnce`, one pass): each run whose row moved
 * since it was last looked at is looked at, and each files folder of it that is due is listed (the Run door's `products`). A run of before
 * the rows is listed by the same pass, a few runs at a time. A verb: it reads the store afresh on every pass and carries nothing a restart
 * must not lose.
 */
import { Cause, type Duration, Effect } from 'effect';
import { paced, whyOf } from '../pace/paced.verb.ts';
import { RunId } from '../record/record.model.ts';
import { RUNS_PREFIX, RUNSTATUS_PREFIX } from '../runs/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { asked, EngineService, unreadableJournal, type Engine } from '../runtime-client.ts';
import type { Told } from './products.store.ts';

/** The sweep's backstop: a write another process made, or a listing that did not read, is looked at again within this. */
const PRODUCTS_EVERY = '1 minute' satisfies Duration.Input;

/** The most runs one pass lists: one with nothing due costs no place. */
export const RUNS_A_PASS = 8;

/**
 * What a task's closeout told the runtime of its artifacts (`Told`), off its journal, which holds the names the run did not find.
 * @param e The engine whose journals are read.
 */
export const toldTo = (e: Engine) => (task: string) =>
  asked('view', e.view(task)).pipe(
    Effect.map((view) => {
      const closeout = view.state.attempts.at(-1)?.closeout as { readonly artifacts?: unknown } | null | undefined;
      return Array.isArray(closeout?.artifacts) ? (closeout.artifacts as readonly unknown[]) : [];
    }),
    Effect.catchCause((cause) => (unreadableJournal(Cause.squash(cause)) === undefined ? Effect.failCause(cause) : Effect.succeed([]))),
  ) satisfies ReturnType<Told>;

/**
 * One pass: the runs due a look taken in turn, those at work first, until `RUNS_A_PASS` were listed. A run whose files do not read stays
 * due, is said once while the reason stands (`said`), and stops no other. Answers how many runs it listed.
 * @param said What the passes before said of the runs whose files did not read, by run: kept up to date.
 */
export const productsOnce = Effect.fn('productsOnce')(function* (said: Map<string, string> = new Map()) {
  const { products } = yield* RunDoor;
  const told = toldTo(yield* EngineService);
  let listed = 0;
  for (const id of yield* products.due()) {
    if (listed === RUNS_A_PASS) break;
    const did = yield* Effect.suspend(() => products.list(RunId.read(id), told)).pipe(
      Effect.tap(() => Effect.sync(() => said.delete(id))),
      Effect.catchCause((cause) => {
        const why = whyOf(cause);
        if (said.get(id) === why) return Effect.succeed(false);
        said.set(id, why);
        return Effect.as(Effect.logWarning(`the files of ${id} could not be listed, and are tried again: ${why}`), false);
      }),
    );
    if (did) listed += 1;
  }
  return listed;
});

/** The sweep for as long as the daemon runs: a pass woken by a write of a run, again at once while a pass filled its places (`paced`). */
export const productSweep = () => {
  const said = new Map<string, string>();
  return paced(() => productsOnce(said), {
    every: PRODUCTS_EVERY,
    wakes: { under: [RUNS_PREFIX, RUNSTATUS_PREFIX] },
    again: (listed) => listed === RUNS_A_PASS,
    words: 'The files steps left could not be listed this sweep',
  });
};
