/**
 * The versions of a fetched plugin's local servers, pinned as it is installed or updated: a server whose package names one exact version
 * keeps it, with no question to npm; any other is recorded at the version npm gives now, so what a gate shows later is what runs. npm not
 * answering refuses the whole, naming the package, and a package npm lacks leaves its server out.
 */
import { Effect } from 'effect';
import type { StatusDetails } from 'objects';
import type { PluginServerRead } from '../../contracts/plugin-install.contract.ts';
import { isExactVersion } from '../factory/local-servers/index.ts';
import { factoryServerRefusal, type FactoryServer } from '../factory/servers/index.ts';
import { Invalid } from '../refusal/refusal.ts';
import type { PluginFolderRead } from './plugin-read.store.ts';
import { currentVersion } from './plugin-registry.store.ts';

/** A server with its version settled: as the contract reads it, and as the library would record it. */
type Pinned = { readonly read: PluginServerRead; readonly write: FactoryServer };

/** What a server is refused for where npm has no version of its package that matches. */
const noVersion = (identifier: string, wanted: string) =>
  `npm has no ${identifier}${wanted === '' ? '' : `@${wanted}`}. Record the server yourself, by a package npm has and its exact version.`;

/** The server `read`, written as `write`, with its version settled: npm is asked only where it names no exact one. */
const versionPinned = Effect.fnUntraced(function* (read: PluginServerRead, write: FactoryServer, work: string, details: StatusDetails) {
  if (!('package' in write) || read.program !== null || read.variables || read.refusal !== null) return { read, write } satisfies Pinned;
  const { identifier, version: wanted } = write.package;
  const answer = isExactVersion(wanted) ? ({ kind: 'version', version: wanted } as const) : yield* currentVersion(work, identifier, wanted);
  if (answer.kind === 'unanswered')
    return yield* Effect.fail(
      new Invalid({
        message: `npm did not say the current version of ${identifier}, which the server ${read.name} runs (${answer.why}), so nothing was written: check the machine reaches its npm registry, then ask again.`,
        details,
      }),
    );
  if (answer.kind === 'none') return { read: { ...read, refusal: noVersion(identifier, wanted) }, write } satisfies Pinned;
  const pinned = { ...write, package: { ...write.package, version: answer.version } } satisfies FactoryServer;
  return { read: { ...read, refusal: factoryServerRefusal(pinned) ?? null }, write: pinned } satisfies Pinned;
});

/**
 * The plugin `folder` with each local server at one exact version, or left out with why. Refused (`Invalid`) where npm does not answer.
 * @param folder The plugin as read from its folder.
 * @param work The work folder of the install, beneath which npm is asked.
 * @param details What a refusal is about, as the api serves it.
 */
export const serversPinned = Effect.fn('serversPinned')(function* (folder: PluginFolderRead, work: string, details: StatusDetails) {
  const reads: PluginServerRead[] = [];
  const servers: Record<string, FactoryServer> = {};
  for (const read of folder.read.servers) {
    const write = folder.servers[read.name];
    const pinned = write === undefined ? { read } : yield* versionPinned(read, write, work, details);
    reads.push(pinned.read);
    if ('write' in pinned) servers[read.name] = pinned.write;
  }
  return { ...folder, read: { ...folder.read, servers: reads }, servers } satisfies PluginFolderRead;
});
