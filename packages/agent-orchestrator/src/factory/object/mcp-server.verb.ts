/**
 * A factory's MCP servers as objects (`McpServer`, `McpServerList`, from `objects`), in the factory's namespace: its record as `nemia
 * get mcpservers` lists it (`FACTORY_SERVERS`: its record, and the library servers it added, those marked `status.origin`), each
 * header's value masked (`maskedHeaders`), never a secret served, and the state the harness reports read live, in one ask for the list
 * (`mcpServerMetadata` reads one server's metadata with no ask); why the states were not read, where the look failed, is each server's
 * `status.error`. The default factory records none. And Nemia's builtin servers (`builtinServerList`), each with its spec alone and no
 * namespace: a server a factory may record, offered, not one any factory has; its headers as Nemia gives
 * them, which name no secret, so the board records it as offered.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../../config/root.store.ts';
import { API_VERSION, type McpServer, type McpServerList } from 'objects';
import { partialOf } from '../../kind-table/index.ts';
import { NotFound, type Invalid } from '../../refusal/refusal.ts';
import { BUILTIN_SERVERS, builtinServers } from '../servers/servers.store.ts';
import { maskedHeaders, type FactoryServer } from '../servers/index.ts';
import { FACTORY_SERVERS, serversRecorded, type ServerListed, type ServersListing } from '../servers/servers.verb.ts';
import { addedServersReadable } from '../../library/library.verb.ts';
import { factoryFiled } from './factory.verb.ts';
import { atRevisions, bornAt, objectsListed, type AtRevisions, type ObjectQuery } from '../../object/listed.verb.ts';

/**
 * A server's spec, as its record holds it, each header masked where `masked`.
 * @param server The server as its record holds it.
 * @param masked Whether each header's value is served as the mask.
 */
export const specOf = (server: FactoryServer, masked = true) => ({
  type: server.type,
  url: server.url,
  ...(server.headers === undefined ? {} : { headers: masked ? maskedHeaders(server.headers) : { ...server.headers } }),
  ...(server.oauth === undefined ? {} : { oauth: { ...server.oauth } }),
});

/**
 * The object of the server `s` of the factory `namespace`, filed at `filedAt`, its states unread for `unread` where they were.
 * @param s The server as the factory lists it.
 * @param namespace The factory's name.
 * @param filedAt When the server was filed, its object's creation time.
 * @param unread Why the servers' states were not read, or null where they were.
 * @param at The revisions of the McpServer kind.
 */
export const mcpServerOf = (s: ServerListed, namespace: string, filedAt: string, unread: string | null, at: AtRevisions) => {
  const spec = specOf(s);
  const error = s.error ?? unread ?? undefined;
  const status: NonNullable<McpServer['status']> = {
    ...(s.state === null ? {} : { state: s.state }),
    ...(s.tools === undefined ? {} : { tools: s.tools }),
    ...(error === undefined ? {} : { error }),
    ...(s.origin === undefined ? {} : { origin: s.origin }),
  };
  return {
    apiVersion: API_VERSION,
    kind: 'McpServer',
    metadata: { name: s.name, namespace, creationTimestamp: filedAt, resourceVersion: at.stamp(namespace, s.name) },
    spec,
    status,
  } satisfies McpServer;
};

/**
 * The servers of the factory `namespace`, read now at `home`; none for the default factory, which the door answers with no listing;
 * `NotFound` where no factory has the name.
 */
const serversOf = Effect.fn('serversOf')(function* (home: string, namespace: string, at: AtRevisions) {
  const { factory, listing: filed } = yield* factoryFiled(home, namespace);
  if (filed === undefined) return [];
  const listing: ServersListing = yield* FACTORY_SERVERS.handler({ factory: namespace });
  return listing.servers.map((s) => mcpServerOf(s, namespace, factory.metadata.creationTimestamp, listing.unread, at));
});

/** A page of the servers of the factory `namespace` (`McpServerList`), read now at the store `home`. */
export const mcpServerList = Effect.fn('mcpServerList')(function* (home: string, namespace: string, query: ObjectQuery) {
  const at = yield* atRevisions('McpServer', home);
  const listed: McpServerList = yield* objectsListed('McpServer', yield* serversOf(home, namespace, at), query, 'server', at.head);
  return listed;
});

/** `NotFound` for the server `name` the factory `namespace` records none of, saying how to list or record one. */
const noServer = (namespace: string, name: string) =>
  Effect.fail<NotFound | Invalid>(
    new NotFound({
      message: `no server ${name} in the factory ${namespace}: list them with nemia get mcpservers -n ${namespace}, or record it with nemia apply -f server.yaml -n ${namespace}`,
      details: { kind: 'McpServer', name },
    }),
  );

/**
 * The server `name` of the factory `namespace` as an object; `NotFound` where it has none of that name.
 * @param home The store's root.
 * @param namespace The factory's name.
 * @param name The server's name.
 * @param from `listed` for what the factory's sessions are handed, its record and its adds; `recorded` for its own record alone, which a
 * proposal writes.
 */
export const mcpServerObject = Effect.fn('mcpServerObject')(function* (
  home: string,
  namespace: string,
  name: string,
  from: 'listed' | 'recorded' = 'listed',
) {
  const found = (yield* serversOf(home, namespace, yield* atRevisions('McpServer', home))).find((s) => s.metadata.name === name);
  if (found === undefined || (from === 'recorded' && found.status.origin !== undefined)) return yield* noServer(namespace, name);
  return found;
});

/**
 * The metadata of the server `name` of the factory `namespace` (Kubernetes' `PartialObjectMetadata`), read from the factory's record
 * and its adds: the engine is never asked, so no harness session opens. The same metadata `mcpServerObject` carries; `NotFound` where it
 * records none of that name.
 * @param home The store's root.
 * @param namespace The factory's name.
 * @param name The server's name.
 */
export const mcpServerMetadata = Effect.fn('mcpServerMetadata')(function* (home: string, namespace: string, name: string) {
  const at = yield* atRevisions('McpServer', home);
  const { factory, listing } = yield* factoryFiled(home, namespace);
  const record = listing === undefined ? {} : yield* serversRecorded(namespace, home);
  const added = listing === undefined ? [] : addedServersReadable(home, namespace);
  if (!Object.hasOwn(record, name) && !added.some((a) => a.name === name)) return yield* noServer(namespace, name);
  return partialOf({
    name,
    namespace,
    creationTimestamp: factory.metadata.creationTimestamp,
    resourceVersion: at.stamp(namespace, name),
  });
});

/**
 * The object of the server `name` of the factory `namespace` as a write of `server` would leave it, its state never asked of the
 * harness: a dry run's answer, whose `status` holds no state.
 * @param home The store's root.
 * @param namespace The factory's name.
 * @param name The server's name.
 * @param server The server as the write would record it.
 */
export const mcpServerUnread = Effect.fn('mcpServerUnread')(function* (
  home: string,
  namespace: string,
  name: string,
  server: FactoryServer,
) {
  const at = yield* atRevisions('McpServer', home);
  const { factory } = yield* factoryFiled(home, namespace);
  return mcpServerOf({ ...server, name, state: null }, namespace, factory.metadata.creationTimestamp, null, at);
});

/**
 * A page of Nemia's builtin servers (`McpServerList`), as objects with a spec alone and no namespace: those of `dir`, the package's own by
 * default, sorted by name and cut by the list's query as every list is (`objectsListed`). `Invalid` for a selector, a limit or a token
 * that is not one.
 */
export const builtinServerList = Effect.fn('builtinServerList')(function* (query: ObjectQuery, dir: string = BUILTIN_SERVERS) {
  const filedAt = bornAt(dir);
  const at = yield* atRevisions('McpServer', yield* StoreRoot);
  const servers: McpServer[] = builtinServers(dir).map(({ name, ...server }) => {
    const spec = specOf(server, false);
    return {
      apiVersion: API_VERSION,
      kind: 'McpServer',
      metadata: { name, creationTimestamp: filedAt, resourceVersion: at.stamp(undefined, name) },
      spec,
    };
  });
  const listed: McpServerList = yield* objectsListed('McpServer', servers, query, 'builtin server', at.head);
  return listed;
});
