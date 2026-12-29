/**
 * What a pass leaves out of its filing because a session of it names an MCP server it would not be handed: a local one that is not
 * installed on this machine, or one the run's factory no longer holds. A ready step, a try or a round waits, with a note that names the
 * server; the pass comes again soon for an install, and for a server taken off, once a person has recorded it again. Filed at once, the
 * session would start without that server's tools and spend its try finding out. It reads the record, the disk and the engine and installs
 * nothing: the keeper does (`factory/local-servers/keep.verb.ts`).
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { isLocalServer, unheldServers, type FactoryServers } from '../factory/servers/index.ts';
import { serverInstall } from '../factory/local-servers/phase.verb.ts';
import { addedServersReadable } from '../library/library.verb.ts';
import type { Retry } from '../retry/index.ts';
import type { Filed } from '../setup/setup.verb.ts';
import type { StepSpec } from '../step/step.ts';
import type { Filing } from './file.verb.ts';
import { stepNamed } from './told.verb.ts';

/** Whether a try files a session: not one that only stops, runs a check again, or answers a session held open. */
const startsSession = (f: Filing, r: Retry) => {
  if (r.stopFirst || r.mode === 'recheck') return false;
  const taskId = f.run.steps[r.step]?.taskId;
  return !(r.by === 'ask' && r.mode === 'continue' && taskId && f.closer.awaitsWord(taskId));
};

/**
 * The factory's servers as the run's sessions are handed them, and whether its record reads: where it does not, no server is said to be
 * missing, since the step is refused in the record's own words (`serversBefore`).
 */
const serversHanded = Effect.fnUntraced(function* (f: Filing) {
  const factory = f.run.factory ?? DEFAULT_NAMESPACE;
  const door = yield* FactoryDoor;
  const own = yield* Effect.orElseSucceed(door.servers.read(FactoryName.read(factory)), () => undefined);
  const added = addedServersReadable(f.home, factory).map((a) => [a.name, a.server] as const);
  return { factory, reads: own !== undefined, servers: { ...Object.fromEntries(added), ...own } satisfies FactoryServers };
});

/** Of the servers `names` asks for, each local one of `servers` that cannot start yet, why, and what is said of it where it failed. */
const notInstalled = Effect.fnUntraced(function* (home: string, servers: FactoryServers, names: readonly string[]) {
  const waits: { server: string; why: string; said: string }[] = [];
  for (const name of names) {
    const server = Object.hasOwn(servers, name) ? servers[name] : undefined;
    if (server === undefined || !isLocalServer(server)) continue;
    const { phase, message } = yield* serverInstall(home, server);
    if (phase === 'installed') continue;
    const why = phase === 'failed' ? 'which cannot start' : 'installing';
    waits.push({ server: name, why, said: message === undefined ? '' : `. ${message}` });
  }
  return waits;
});

/**
 * `due` without what names a server the factory does not hold or a local one that is not installed, each left out with a note on `f`, and
 * whether an install is awaited, which brings the next pass soon.
 * @param f The pass's filing.
 * @param due What the pass is due to file, once its setup is done (`setUp`).
 */
export const serversReady = Effect.fn('serversReady')(function* (f: Filing, due: Filed) {
  const mcpOf = (step: StepSpec) => step.agent?.mcp ?? [];
  const names = [...due.tries.filter((r) => startsSession(f, r)).map((r) => r.step), ...due.rounds.map((r) => r.target), ...due.ready];
  const asking = [...new Set(names)].filter((name) => mcpOf(stepNamed(f, name)).length > 0);
  if (!asking.length) return { ...due, awaited: false };
  const { factory, reads, servers } = yield* serversHanded(f);
  const held = new Set<string>();
  let awaited = false;
  for (const name of asking) {
    for (const server of reads ? new Set(unheldServers(mcpOf(stepNamed(f, name)), Object.keys(servers))) : []) {
      held.add(name);
      f.notes.push(
        `${name}: waits for the MCP server ${server}, which ${factory} does not hold: record it again, or add it from your library`,
      );
    }
    for (const { server, why, said } of yield* notInstalled(f.home, servers, mcpOf(stepNamed(f, name)))) {
      held.add(name);
      awaited = true;
      f.notes.push(`${name}: waits for the MCP server ${server}, ${why}: nemia get mcpservers -n ${factory}${said}`);
    }
  }
  return {
    tries: due.tries.filter((r) => !held.has(r.step) || !startsSession(f, r)),
    rounds: due.rounds.filter((r) => !held.has(r.target)),
    checks: due.checks,
    ready: due.ready.filter((name) => !held.has(name)),
    awaited,
  };
});
