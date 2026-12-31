/**
 * What the strays' tests stand on (`src/store-files/strays.test.ts`, `test/products-kills.test.ts`): a sweep of the disk on a day counted
 * from `FIRST`, what the feed says of strays and which are found, over a store `products-stage.ts` made.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { TestEngine } from 'agent-runtime/testing';
import { StoreRoot } from '../src/config/root.store.ts';
import { diskOnce, freshDiskMemory } from '../src/disk/disk.verb.ts';
import { engineOf, over } from '../src/runtime-client.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import type { Store } from './products-stage.ts';
import { clockAt } from './steered.ts';

/** The first day of a test, in milliseconds. */
export const FIRST = Date.parse('2027-01-01T00:00:00.000Z');

/** A day, in milliseconds. */
export const DAY = 24 * 60 * 60 * 1000;

/**
 * What `program` answers over the store `s` on `day`.
 * @param s The store.
 * @param engine The runtime, its stand-in unless a test means the real one.
 * @param day How many days after `FIRST` it is.
 * @param program What is run.
 */
export const placedOn = <A, E, R>(s: Store, engine: Pick<TestEngine, 'layer'>, day: number, program: Effect.Effect<A, E, R>) =>
  Effect.runPromise(
    program.pipe(
      over(engineOf(engine.layer)),
      Effect.provideService(RunDoor, s.door),
      Effect.provideService(StoreRoot, s.home),
      Effect.provide(clockAt({ now: FIRST + day * DAY })),
    ) as Effect.Effect<A, E>,
  );

/**
 * A sweep of the disk, by a daemon started just before it unless it is handed what one remembers.
 * @param s The store.
 * @param engine The runtime, its stand-in unless a test means the real one.
 * @param day How many days after `FIRST` it is.
 * @param memory What the daemon's sweeps remember.
 */
export const sweptOn = (s: Store, engine: Pick<TestEngine, 'layer'>, day: number, memory = freshDiskMemory()) =>
  placedOn(s, engine, day, diskOnce([], memory));

/**
 * What the feed says of strays, in order.
 * @param s The store.
 */
export const strayLinesOf = async (s: Store) =>
  (await Effect.runPromise(s.ks.rows.all<{ line: string }>('SELECT line FROM feed ORDER BY id')))
    .map(({ line }) => JSON.parse(line) as { readonly reason: string; readonly note: string; readonly waits?: string })
    .filter(({ reason }) => reason.startsWith('Stray'));

/**
 * The strays found, by kind and name.
 * @param s The store.
 */
export const straysFound = async (s: Store) =>
  (await Effect.runPromise(s.ks.rows.all<{ at: string }>("SELECT kind || ' ' || name AS at FROM strays ORDER BY at"))).map(({ at }) => at);

/**
 * A file written in the store: where it is.
 * @param s The store.
 * @param rel Its path from the store's root.
 * @param size Its size in bytes.
 */
export const plantedAt = (s: Store, rel: string, size = 5) => {
  const at = path.join(s.home, rel);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.writeFileSync(at, 'x'.repeat(size));
  return at;
};
