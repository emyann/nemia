/**
 * What a factory's MCP page offers to add from your library (`serverAddOfferOf`, proved by `contracts/server-add.contract.ts`).
 */
import type { ServerAddOfferOf } from '../../contracts/server-add.contract';

/**
 * What the Add box does with an MCP server of your library: says it is added already, says the factory's own server of that name is
 * found first, or offers it.
 * @param server The library's server: its name.
 * @param added The names of the servers the factory has added.
 * @param own The names of the servers the factory records itself.
 */
export const serverAddOfferOf: ServerAddOfferOf = (server, added, own) => {
  if (added.includes(server.name)) return { kind: 'added' };
  if (own.includes(server.name)) return { kind: 'shadowed' };
  return { kind: 'add' };
};
