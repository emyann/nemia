/**
 * The keeper of the local MCP servers' packages, for as long as the daemon runs: the one writer of their folder
 * (`install.store.ts`). Each sweep (`packagesKept`) reads what the factories record and add from the library, the disk and the engine, and
 * makes for each package the one move `serverInstallMove` says: files its install, puts a finished one in place, removes one nobody
 * names. An install is a task of the engine on the `command` harness, walled as a check is, with no sign-in: it runs no script of the
 * package or of what it depends on, reaches the network for the registry, and writes the one folder it fills. No step and no read waits
 * on it here: a pass leaves out what names a server that is not there yet (`tick/servers-ready.verb.ts`).
 */
import { Clock, Effect, type Duration } from 'effect';
import { CHECK_NICENESS } from '../../../check/index.ts';
import { checkMounts } from '../../../check/check-mounts/check-mounts.ts';
import { StoreRoot } from '../../../config/root.store.ts';
import { addedServerList } from '../../../library/library.verb.ts';
import { paced } from '../../../pace/paced.verb.ts';
import { asked, EngineService, tried } from '../../../runtime-client.ts';
import { MOMENTUM } from '../../../status/status.ts';
import { retryDelay } from '../../../workqueue/workqueue.ts';
import { cacheEnv } from '../../../workspace/install.verb.ts';
import { FactoryDoor } from '../../door/factories.store.ts';
import { SERVERS_PREFIX } from '../../door/index.ts';
import { FactoryName } from '../../factory.model.ts';
import { DEFAULT_NAMESPACE } from '../../factory.ts';
import { isLocalServer } from '../servers.ts';
import { packageDisk, packageFolder, packageHash, packagePlaced, packageRemoved, packagesHeld, packageStaged } from './install.store.ts';
import { serverInstallMove } from './install.ts';
import type { ServerPackage } from './local.ts';
import { installStanding } from './phase.verb.ts';

/** How long an install may take before it is ended, and tried again. */
const INSTALL_DEADLINE_SECONDS = 10 * 60;

/** The wait after a failed install, longer for each failure in a row, up to the longest. */
const RETRY_BASE_MS = 60_000;
const RETRY_MAX_MS = 60 * 60_000;

/** How long no record names a package before it is removed: longer than a pass takes to file what it read. */
const UNNAMED_MS = 10 * 60_000;

/** What the sweeps of one daemon remember: since when each package is named by nobody. A restart only delays a removal. */
export type PackageMemory = { readonly unnamedSince: Map<string, number> };

/** A daemon's memory before its first sweep. */
export const freshPackageMemory = () => ({ unnamedSince: new Map() }) satisfies PackageMemory;

/**
 * Each package a factory's record or a library server it added names, by its name on the disk, and whether every record read: one that
 * does not may name any package, so nothing is removed on that sweep.
 */
const packagesNamed = Effect.fnUntraced(function* (home: string) {
  const door = yield* FactoryDoor;
  const names = new Set([DEFAULT_NAMESPACE, ...(yield* door.factories.listed()).map((f) => f.name)]);
  const named = new Map<string, ServerPackage>();
  let whole = true;
  for (const name of names) {
    const own = yield* Effect.option(door.servers.read(FactoryName.read(name)));
    const added = yield* Effect.option(tried(() => addedServerList(home, name)));
    if (own._tag === 'None' || added._tag === 'None') whole = false;
    const servers = [
      ...(own._tag === 'Some' ? Object.values(own.value) : []),
      ...(added._tag === 'Some' ? added.value.map((a) => a.server) : []),
    ];
    for (const server of servers) if (isLocalServer(server)) named.set(packageHash(server.package), server.package);
  }
  return { named, whole };
});

/** File the install of `pkg` into its emptied folder. */
const installFiling = Effect.fnUntraced(function* (home: string, hash: string, pkg: ServerPackage, tries: number, now: number) {
  const id = `server-install.${hash}.${now}`;
  const { folder, cache } = yield* Effect.sync(() => packageStaged(home, hash, { task: id, tries }));
  const command = ['npm', 'install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', `${pkg.identifier}@${pkg.version}`];
  yield* asked(
    'file',
    (yield* EngineService).file({
      id,
      harness: 'command',
      priority: MOMENTUM,
      brief: command.join(' '),
      cwd: folder,
      deadlineSeconds: INSTALL_DEADLINE_SECONDS,
      config: {
        command,
        env: cacheEnv(cache),
        niceness: CHECK_NICENESS,
        mounts: checkMounts({ workspace: folder, files: cache, reads: [], granted: [] }).map((m) => ({
          path: m.path,
          readOnly: m.readOnly,
          backendOnly: true as const,
        })),
      },
    }),
  );
});

/** Whether a session that has not ended was handed the package kept in `folder`: its task names the folder. */
const packageInUse = Effect.fnUntraced(function* (folder: string) {
  const { views } = yield* asked('unfinished', (yield* EngineService).unfinished());
  return views.some((v) => !v.state.settled && JSON.stringify(v.state.config ?? {}).includes(folder));
});

/** The one move of a sweep about the package `hash`, named by a record as `pkg` or by none, made. */
const packageKept = Effect.fnUntraced(function* (home: string, hash: string, pkg: ServerPackage | undefined, unnamedLong: boolean) {
  const disk = packageDisk(home, hash);
  if (disk === 'installed' && pkg !== undefined) return 'rest' as const;
  const now = yield* Clock.currentTimeMillis;
  const last = yield* installStanding(home, hash);
  const retryDue = now >= last.endedAt + retryDelay(Math.max(0, last.tries - 1), RETRY_BASE_MS, RETRY_MAX_MS);
  const inUse = unnamedLong && (yield* packageInUse(packageFolder(home, hash)));
  const move = serverInstallMove({ named: pkg !== undefined, inUse, unnamedLong, disk, task: last.task, retryDue });
  if (move === 'install' && pkg !== undefined) yield* installFiling(home, hash, pkg, last.tries + 1, now);
  if (move === 'place') yield* Effect.sync(() => packagePlaced(home, hash));
  if (move === 'remove') yield* Effect.sync(() => packageRemoved(home, hash));
  return move;
});

/**
 * One sweep over every package a record names or the disk holds. Answers whether an install is at work, so the next sweep comes soon.
 * @param memory What the daemon's sweeps remember.
 */
export const packagesKept = Effect.fn('packagesKept')(function* (memory: PackageMemory) {
  const home = yield* StoreRoot;
  const { named, whole } = yield* packagesNamed(home);
  const held = packagesHeld(home);
  const now = yield* Clock.currentTimeMillis;
  for (const hash of memory.unnamedSince.keys()) if (named.has(hash) || !held.includes(hash)) memory.unnamedSince.delete(hash);
  let working = false;
  for (const hash of new Set([...named.keys(), ...held])) {
    const pkg = named.get(hash);
    const since = memory.unnamedSince.get(hash) ?? now;
    if (pkg === undefined) memory.unnamedSince.set(hash, since);
    const move = yield* packageKept(home, hash, pkg, whole && pkg === undefined && now - since >= UNNAMED_MS);
    if (move === 'wait' || move === 'install') working = true;
  }
  return working;
});

/** The sweep's backstop: the library's files wake nothing, and an install's end neither. */
const KEEP_EVERY: Duration.Input = '10 seconds';

/** The keeper: a sweep each time a factory's servers are written, each `KEEP_EVERY` and, while an install is at work, each second. */
export const serverPackages = () => {
  const memory = freshPackageMemory();
  return paced(() => packagesKept(memory), {
    every: KEEP_EVERY,
    wakes: { under: [SERVERS_PREFIX] },
    again: (working) => working,
    words: 'The packages of the local MCP servers could not be kept this sweep',
  });
};
