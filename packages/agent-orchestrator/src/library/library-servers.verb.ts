/**
 * The store's library of MCP servers, kept at the store's level (`workflows/mcpservers.json`): the user library's servers beside Nemia's
 * builtins as objects in no namespace, each with the factories that add it, and a server recorded or taken off. Apart from the library's
 * adds, since it reads the factory's servers' verbs, which the pass reaches.
 */
import { API_VERSION, type CatalogTrust, type McpServer, type McpServerList, type McpServerWrite } from 'objects';
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { builtinServers, BUILTIN_SERVERS } from '../factory/servers/servers.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { atRevisions, objectsListed, type AtRevisions, type ObjectQuery } from '../object/listed.verb.ts';
import { specOf } from '../factory/object/mcp-server.verb.ts';
import { headersKept, writeRefusal } from '../factory/servers/servers.verb.ts';
import { factoryServerRefusal, serverNameRefusal } from '../factory/servers/index.ts';
import { installedPlugins, libraryServers, serverDigest, writeLibraryServers } from './library.store.ts';
import { CatalogDoor } from '../skills/catalog.store.ts';
import { libraryUsers, recordedAt } from './library.verb.ts';

/** Where a plugin's server came from, as served. */
type ServerInstalled = NonNullable<NonNullable<McpServer['status']>['installed']>;

/**
 * The library's MCP servers as objects, in no namespace: the user library's, each header masked, then each builtin no user server of its
 * name shadows, each with the factories that add it.
 * @param home The store's root.
 * @param at The revisions of the McpServer kind, read now where none are given.
 */
export const libraryServerObjects = Effect.fn('libraryServerObjects')(function* (home: string, at?: AtRevisions) {
  const stamps = at ?? (yield* atRevisions('McpServer', home));
  const mine = libraryServers(home);
  const catalogs = yield* (yield* CatalogDoor).catalogs.list();
  const filedAt = recordedAt(home, DEFAULT_NAMESPACE);
  const own = yield* Effect.all(
    Object.entries(mine).map(([name, server]) =>
      serverObject(home, name, specOf(server), 'user', filedAt, stamps, installedOf(home, name, server, catalogs)),
    ),
  );
  const builtin = yield* Effect.all(
    builtinServers(BUILTIN_SERVERS)
      .filter((s) => mine[s.name] === undefined)
      .map(({ name, ...server }) => serverObject(home, name, specOf(server, false), 'builtin', filedAt, stamps, undefined)),
  );
  return [...own, ...builtin].sort((a, b) =>
    a.metadata.name < b.metadata.name ? -1 : a.metadata.name > b.metadata.name ? 1 : 0,
  ) satisfies McpServer[];
});

/**
 * Where the user library's server `name` was installed from, where a plugin brought it: its pin, and whether the server was edited
 * since.
 */
const installedOf = (
  home: string,
  name: string,
  server: Parameters<typeof serverDigest>[0],
  catalogs: readonly { readonly name: string; readonly spec: { readonly trust: CatalogTrust } }[],
) => {
  const found = Object.entries(installedPlugins(home)).find(([, pin]) => pin.servers[name] !== undefined);
  if (found === undefined) return undefined;
  const [plugin, pin] = found;
  const digest = pin.servers[name] ?? '';
  const catalog = catalogs.find((c) => c.name === pin.catalog);
  return {
    plugin,
    ...(catalog === undefined ? {} : { catalog: { name: catalog.name, trust: catalog.spec.trust } }),
    url: pin.sourceUrl,
    ref: pin.ref,
    commit: pin.commit,
    path: pin.path,
    license: pin.license,
    digest,
    edited: serverDigest(server) !== digest,
  } satisfies ServerInstalled;
};

/** The object of the library server `name` at `origin`, with the factories that add it and, where a plugin installed it, its origin. */
const serverObject = (
  home: string,
  name: string,
  spec: McpServer['spec'],
  origin: 'user' | 'builtin',
  filedAt: string,
  at: AtRevisions,
  installed: ServerInstalled | undefined,
) =>
  Effect.map(libraryUsers(home, { kind: 'McpServer', name }), (factories) => {
    const status = { origin, factories, ...(installed === undefined ? {} : { installed }) };
    return {
      apiVersion: API_VERSION,
      kind: 'McpServer',
      metadata: { name, creationTimestamp: filedAt, resourceVersion: at.stamp(undefined, name) },
      spec,
      status,
    } satisfies McpServer;
  });

/**
 * The library's server `name` recorded in the user library from `write`, a header sent as the mask keeping the value held, refused
 * `Invalid` as a factory's server write is. With `dryRun` nothing is recorded, and the answer is the record as it would be stored.
 * @param home The store's root.
 * @param name The server's name.
 * @param write The server's write as it was sent.
 */
export function libraryServerWritten(home: string, name: string, write: McpServerWrite, { dryRun = false }: { dryRun?: boolean } = {}) {
  const bad = serverNameRefusal(name) ?? writeRefusal(write);
  if (bad !== undefined) throw new Invalid({ message: bad, details: { kind: 'McpServer', name } });
  const { type, ...rest } = write;
  const server = { ...rest, type: type ?? 'http' };
  const refused = factoryServerRefusal(server);
  if (refused !== undefined) throw new Invalid({ message: `${refused} Nothing was recorded.`, details: { kind: 'McpServer', name } });
  const mine = libraryServers(home);
  const kept = headersKept(server, mine[name]);
  if (!dryRun) writeLibraryServers(home, { ...mine, [name]: kept });
  return kept;
}

/**
 * The user library's server `name` as an object, from the record a write would store (`libraryServerWritten` under `dryRun`), with the
 * factories that add it as they stand: what a read after the write would answer, with nothing read back.
 * @param home The store's root.
 * @param name The server's name.
 * @param server The record the write would store.
 */
export const libraryServerPreviewed = Effect.fn('libraryServerPreviewed')(function* (
  home: string,
  name: string,
  server: ReturnType<typeof libraryServerWritten>,
) {
  const catalogs = yield* (yield* CatalogDoor).catalogs.list();
  return yield* serverObject(
    home,
    name,
    specOf(server),
    'user',
    recordedAt(home, DEFAULT_NAMESPACE),
    yield* atRevisions('McpServer', home),
    installedOf(home, name, server, catalogs),
  );
});

/**
 * A page of the library's MCP servers (`McpServerList`), cut by the list's query as every list is (`objectsListed`).
 * @param home The store's root.
 * @param query The list's query: its selector, limit and token.
 */
export const libraryServerList = Effect.fn('libraryServerList')(function* (home: string, query: ObjectQuery) {
  const at = yield* atRevisions('McpServer', home);
  const listed: McpServerList = yield* objectsListed('McpServer', yield* libraryServerObjects(home, at), query, 'library server', at.head);
  return listed;
});
