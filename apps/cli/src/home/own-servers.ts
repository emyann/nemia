/**
 * The MCP servers a person's own session in a factory's home is given (`nemia factory home`): which of the factory's recorded ones
 * (`ownServersOf`, proved by `contracts/own-servers.contract.ts`), since the api serves no Secret's value, and the text Claude Code takes
 * them in, one `mcpServers` object, as its own `.mcp.json` writes it (`serversText`): a remote one by its url, headers and OAuth client,
 * a local one run by npx at its exact version, its two folders put in. Pure.
 */
import { filledIn, type EnvValue, type McpServerSpec, type RecordFolders } from 'objects';
import type { OwnServersOf } from '../../contracts/own-servers.contract.ts';

/** A server as the api serves it: its name and its spec. */
export type ServedServer = { readonly name: string; readonly spec: McpServerSpec };

/** The keys of Secrets `values` names, each as `<secret>/<key>`. */
const secretsIn = (values: Readonly<Record<string, EnvValue>> | undefined) =>
  Object.values(values ?? {}).flatMap((value) =>
    typeof value === 'string' ? [] : [`${value.valueFrom.secretKeyRef.name}/${value.valueFrom.secretKeyRef.key}`],
  );

/**
 * A served server as the choice reads it: its name, and the keys of Secrets its headers and its environment name.
 * @param server The server.
 */
export const ownServerFacts = (server: ServedServer) => ({
  name: server.name,
  secrets: [...secretsIn(server.spec.headers), ...secretsIn(server.spec.env)],
});

/**
 * The servers the session is given, those no Secret gives a value of, and those left out.
 * @param servers Each recorded server, by its name and the keys of Secrets it names.
 */
export const ownServersOf: OwnServersOf = (servers) => ({
  given: servers.filter((server) => server.secrets.length === 0),
  left: servers.filter((server) => server.secrets.length > 0),
});

/** The plain values of `values`, each passed through `filled`. */
const plain = (values: Readonly<Record<string, EnvValue>>, filled: (text: string) => string = (text) => text) =>
  Object.fromEntries(
    Object.entries(values).flatMap(([name, value]) => (typeof value === 'string' ? [[name, filled(value)] as const] : [])),
  );

/** One server as Claude Code reads it: a local one as npx runs its package, or the program it names of it. */
const serverOf = (spec: McpServerSpec, folders: RecordFolders) => {
  if (spec.package === undefined)
    return {
      type: spec.type,
      url: spec.url ?? '',
      ...(spec.headers !== undefined && { headers: plain(spec.headers) }),
      ...(spec.oauth !== undefined && { oauth: spec.oauth }),
    };
  const at = `${spec.package.identifier}@${spec.package.version}`;
  const filled = (text: string) => filledIn(text, folders);
  return {
    type: spec.type,
    command: 'npx',
    args: ['--yes', ...(spec.command === undefined ? [at] : [`--package=${at}`, '--', spec.command]), ...(spec.args ?? []).map(filled)],
    ...(spec.env !== undefined && { env: plain(spec.env, filled) }),
  };
};

/**
 * The text Claude Code's `--mcp-config` takes the given servers in.
 * @param servers Every recorded server, as the api serves it.
 * @param given The names of those the session is given (`ownServersOf`).
 * @param folders The folders a local server's arguments and environment may name: the session's own.
 */
export const serversText = (servers: readonly ServedServer[], given: readonly string[], folders: RecordFolders) =>
  JSON.stringify({
    mcpServers: Object.fromEntries(
      servers.flatMap(({ name, spec }) => (given.includes(name) ? [[name, serverOf(spec, folders)] as const] : [])),
    ),
  });
