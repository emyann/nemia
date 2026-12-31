/**
 * What names a key of a factory's Secrets (`secretUsers`), the one list of it: each variable of a local server the factory records or
 * added from the library. What else comes to name one is listed here too, so a read, a removal and the wait of a step cannot differ.
 */
import { Effect } from 'effect';
import type { SecretUse } from '../../contracts/secret-awaited.contract.ts';
import { StoreRoot } from '../config/root.store.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { secretsNamed } from '../factory/local-servers/index.ts';
import { isLocalServer, type FactoryServers } from '../factory/servers/index.ts';
import { addedServerList } from '../library/library.verb.ts';
import { tried } from '../runtime-client.ts';

/**
 * Each key of a Secret the servers `servers` name, by the server's name, then the variable's.
 * @param servers The servers a factory's sessions are handed, by name.
 */
export const serverUses = (servers: FactoryServers) =>
  Object.keys(servers)
    .sort()
    .flatMap((server) => {
      const recorded = servers[server];
      const named = recorded === undefined || !isLocalServer(recorded) ? [] : secretsNamed(recorded.env);
      return named.map(({ name, key, as }) => ({ name, key, by: { kind: 'McpServer', name: server, as } }) satisfies SecretUse);
    });

/**
 * Each use of a key of the factory's Secrets: what names it, and the variable it is given as. Fails where the factory's servers or its adds
 * do not read, in their words, rather than say that nothing names a key.
 * @param factory The factory's name, `default` among them.
 */
export const secretUsers = Effect.fn('secretUsers')(function* (factory: string) {
  const home = yield* StoreRoot;
  const own = yield* (yield* FactoryDoor).servers.read(FactoryName.read(factory));
  const added = yield* tried(() => addedServerList(home, factory));
  return serverUses({ ...Object.fromEntries(added.map(({ name, server }) => [name, server])), ...own });
});
