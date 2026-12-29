/**
 * What npm said last of an install filed as a task of the engine, as a failure is told: a run's worktree's (`install.verb.ts`) and a local
 * MCP server's package's (`factory/local-servers/phase.verb.ts`).
 */
import { Effect } from 'effect';
import { lastLines } from '../check/index.ts';
import { asked, type Engine } from '../runtime-client.ts';

/** How much of the end of what npm said is read for the lines a failure is told in. */
const SAID_BYTES = 16 * 1024;

/**
 * What npm said last of the install `id`, or how it ended where it said nothing.
 * @param e The engine that ran it.
 * @param id The install's task.
 */
export const npmSaid = Effect.fnUntraced(function* (e: Engine, id: string) {
  const [stderr, stdout] = yield* Effect.all([
    asked('output', e.output(id, 'stderr', SAID_BYTES)),
    asked('output', e.output(id, 'stdout', SAID_BYTES)),
  ]);
  const said = lastLines(stderr?.trim() ? stderr : (stdout ?? ''), 10).trim();
  if (said) return said;
  const attempt = (yield* asked('view', e.view(id))).state.attempts.at(-1);
  return `npm ended with no word (${attempt?.reason ?? 'it never started'}): ae logs ${id}`;
});
