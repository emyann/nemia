/**
 * The MCP servers the steps of a start name, asked of its factory before a run is written: your own library's workflows are judged by no
 * write, since they belong to no factory, and a new factory holds no server before it exists.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { unheldNamed } from '../factory/servers/index.ts';
import type { RefusedCall } from '../fixes/index.ts';
import { libraryServerThere } from '../library/library.store.ts';
import type { StepSpec } from '../step/step.ts';
import { serversHeldBy } from '../workflows/named-servers.verb.ts';
import { unheldRefused } from './refused.ts';

/**
 * `steps` as they are, refused (`Invalid`, naming each) where one names a server `factory` does not hold.
 * @param factory The factory the run is started in, `default` for none.
 * @param workflow The workflow's name.
 * @param steps Its steps, each with its agent as its hires fill it.
 * @param call The start refused, whose ways out make it again.
 */
export const startServersHeld = Effect.fn('startServersHeld')(function* (
  factory: string,
  workflow: string,
  steps: StepSpec[],
  call: RefusedCall | undefined,
) {
  const named = steps.flatMap((step) => (step.agent?.mcp ?? []).map((server) => ({ step: step.name, server })));
  if (named.length === 0) return steps;
  const home = yield* StoreRoot;
  const missing = unheldNamed(named, yield* serversHeldBy(factory));
  const refused = unheldRefused(factory, workflow, missing, (server) => libraryServerThere(home, server) !== 'none', call);
  return refused === undefined ? steps : yield* Effect.fail(refused);
});
