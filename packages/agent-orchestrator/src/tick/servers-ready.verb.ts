/**
 * What a pass leaves out of its filing because a session of it names an MCP server it would not be handed: a local one that is not
 * installed on this machine, one the run's factory no longer holds, one that names a key of a Secret with no value, or one that takes a
 * Secret on a harness that cannot keep it to the server. A ready step, a try or a round waits, with a note that names the
 * server; the pass comes again soon for an install, for a server taken off once a person has recorded it again, and for a key once its
 * value is set, whose write wakes the run (`controller/run.verb.ts`). Filed at once, the
 * session would start without that server's tools and spend its try finding out. It reads the record, the disk and the engine and installs
 * nothing: the keeper does (`factory/local-servers/keep.verb.ts`).
 */
import { Effect, Result } from 'effect';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { isLocalServer, unheldServers, type FactoryServers } from '../factory/servers/index.ts';
import { serverInstall } from '../factory/local-servers/phase.verb.ts';
import { givesServersSecrets } from '../harness/harness.ts';
import { awaitedUses } from '../secret/index.ts';
import { SecretDoor } from '../secret/secret.store.ts';
import { serverUses } from '../secret/users.verb.ts';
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
 * What each step of `asking` that names a server given a Secret waits for, as its note says it: a harness that can keep the value to the
 * server, else each key with no value and the command that sets it. Asks nothing of the store where no server of `servers` takes one. A
 * Secret whose file does not read holds each such step, in the store's words.
 */
const secretWaits = Effect.fnUntraced(function* (factory: string, servers: FactoryServers, asking: readonly StepSpec[]) {
  const named = asking.flatMap((step) => {
    const uses = serverUses(servers).filter(({ by }) => step.agent?.mcp?.includes(by.name) === true);
    return uses.length === 0 ? [] : [{ step, uses }];
  });
  if (named.length === 0) return [];
  const set = yield* Effect.result((yield* SecretDoor).secrets.keys(factory));
  return named.flatMap(({ step, uses }) => {
    const { name } = step;
    if (!givesServersSecrets(step.harness)) {
      const taking = [...new Set(uses.map(({ by }) => by.name))].join(', ');
      return [
        {
          name,
          note: `${name}: waits, since its harness cannot keep a Secret to the MCP server ${taking} alone: run the step on a harness that can, or give the server no Secret`,
        },
      ];
    }
    if (Result.isFailure(set)) return [{ name, note: `${name}: waits for a Secret of ${factory}: ${set.failure.message}` }];
    return awaitedUses(set.success, uses).map((use) => ({
      name,
      note: `${name}: waits for the key ${use.key} of the Secret ${use.name}, which the MCP server ${use.by.name} is given as ${use.by.as}: nemia factory secret set ${factory} ${use.name} ${use.key}, the value on stdin`,
    }));
  });
});

/**
 * `due` without what names a server the factory does not hold, a local one that is not installed or one whose Secret has no value, each
 * left out with a note on `f`, and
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
  for (const { name, note } of yield* secretWaits(
    factory,
    servers,
    asking.map((name) => stepNamed(f, name)),
  )) {
    held.add(name);
    f.notes.push(note);
  }
  return {
    tries: due.tries.filter((r) => !held.has(r.step) || !startsSession(f, r)),
    rounds: due.rounds.filter((r) => !held.has(r.target)),
    checks: due.checks,
    ready: due.ready.filter((name) => !held.has(name)),
    awaited,
  };
});
