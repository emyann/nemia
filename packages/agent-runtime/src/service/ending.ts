/** The engine's verbs that tell a session's end at once: the stream of ended tasks and the look at the live sessions. */
import type { Effect } from 'effect';
import { endedOf } from '../harness/detached/woken.ts';
import { look } from '../core/engine/look.ts';
import type { Runner } from '../harness/seam.ts';
import type { Journal } from '../core/engine/journal.ts';

/**
 * `ended` and `look`, with the engine's `watch` beside them, handed on as it is.
 * @param root The engine's store root, whose socket `ended` listens on.
 * @param go Runs a program over the engine's journal and runner.
 * @param watch The engine's `watch`.
 */
export const endingVerbsOf = <W>(root: string, go: <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.Effect<A, E>, watch: W) => ({
  watch,
  ended: () => endedOf(root),
  look: () => go(look()),
});
