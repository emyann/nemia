/**
 * The machine's wall with the person's word on it, read for the pass, the readiness and the verbs: apart from `wall.verb.ts`, whose
 * command entry the pass's own files are below.
 */
import { Effect } from 'effect';
import type { Engine } from '../runtime-client.ts';
import { readBare } from './bare.store.ts';
import { wallServed } from './wall.ts';

/**
 * The machine's wall as the engine `e` reads it, with the person's word on the store at `home`.
 * @param e The engine whose sessions it is about.
 * @param home The store's root.
 */
export const wallOf = Effect.fnUntraced(function* (e: Pick<Engine, 'wall'>, home: string) {
  return wallServed(yield* e.wall(), readBare(home));
});
