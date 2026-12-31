/**
 * A task's MCP servers, as a harness is handed them: what the engine refuses of a task's `mcp`, which is every server its session
 * has, and that map written to a config file for a harness that reads one. And as Codex is handed them: the server names an
 * operator's Codex config already has, and a task's servers as its `mcp_servers` table.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { LocalMcpServer, McpServer, RemoteMcpServer } from './seam.ts';
import type { TransportOf } from '../../contracts/transport.contract.ts';
import { MCP_TRANSPORTS } from './mcp-transports.ts';

export type { McpTransport } from './mcp-transports.ts';
export { MCP_TRANSPORTS } from './mcp-transports.ts';

/**
 * A server's written `type` as its transport: itself where `MCP_TRANSPORTS` names it, `unknown` otherwise
 * (`contracts/transport.contract.ts`).
 * @param written The server's `type` as the task wrote it, of any value.
 */
export const transportOf: TransportOf = (written) => MCP_TRANSPORTS.find((transport) => transport === written) ?? 'unknown';

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const isStringMap = (v: unknown) => isMap(v) && Object.values(v).every((s) => typeof s === 'string');

/** Why `<at>.secretEnv` does not name a secret for each of a server's variables — or `undefined`. */
const secretEnvRefuses = (at: string, given: unknown, env: unknown) => {
  if (!isMap(given))
    return `\`${at}.secretEnv\` is not a map of variables to secrets. Give an object of variable names to secret names, like { "API_TOKEN": "api-token" }.`;
  const odd = Object.keys(given).find((variable) => !/^[A-Za-z_]\w*$/.test(variable));
  if (odd !== undefined)
    return `\`${at}.secretEnv.${odd}\` is not a variable's name. Name it with letters, digits and underscores, a letter or an underscore first.`;
  const unnamed = Object.keys(given).find((variable) => typeof given[variable] !== 'string' || !given[variable]);
  if (unnamed !== undefined) return `\`${at}.secretEnv.${unnamed}\` names no secret. Give the name the engine's \`secrets\` knows it by.`;
  const twice = Object.keys(given).find((variable) => isMap(env) && Object.hasOwn(env, variable));
  if (twice === undefined) return undefined;
  return `\`${at}\` gives \`${twice}\` in \`env\` and in \`secretEnv\`: one would hide the other. Keep it in \`secretEnv\` if it is a secret, else in \`env\`.`;
};

/** Why `mcp.<name>`, a server with a `command`, is not one a harness can start — or `undefined`. */
const localRefuses = (name: string, server: Record<string, unknown>) => {
  const at = `\`mcp.${name}\``;
  if (typeof server.command !== 'string' || !server.command)
    return `\`mcp.${name}.command\` is not a program to run. Give it as a string, like "npx".`;
  if (server.type !== undefined && server.type !== 'stdio')
    return `${at} has a \`command\` and \`type: ${JSON.stringify(server.type)}\`. Leave \`type\` out, or give "stdio".`;
  if (server.args !== undefined && !(Array.isArray(server.args) && server.args.every((a) => typeof a === 'string'))) {
    return `\`mcp.${name}.args\` is not a list of strings. Give one argument per entry, like ["-y", "@playwright/mcp"].`;
  }
  if (server.env !== undefined && !isStringMap(server.env))
    return `\`mcp.${name}.env\` is not a map of strings. Quote every value, like { "PORT": "3000" }.`;
  return server.secretEnv === undefined ? undefined : secretEnvRefuses(`mcp.${name}`, server.secretEnv, server.env);
};

/**
 * Why `mcp.<name>.oauth` is not an OAuth client — or `undefined`. It holds what a sign-in needs and no secret: a task's `config` is
 * journalled with it, and the harness reads a secret from its own store alone, so one named here is refused by name.
 */
const oauthRefuses = (name: string, oauth: unknown) => {
  if (!isMap(oauth)) return `\`mcp.${name}.oauth\` is not an OAuth client. Give it as { "clientId": "Iv23li...", "callbackPort": 8791 }.`;
  const odd = Object.keys(oauth).find((k) => !['clientId', 'callbackPort'].includes(k));
  if (odd) {
    return `\`mcp.${name}.oauth\` has \`${odd}\`, which it does not take: it holds \`clientId\` and \`callbackPort\` and no secret, which Claude Code reads from its own store alone. Take \`${odd}\` off it.`;
  }
  if (typeof oauth.clientId !== 'string' || !oauth.clientId)
    return `\`mcp.${name}.oauth\` names no client. Set \`clientId\` to the OAuth app's client id, as a string.`;
  const port = oauth.callbackPort;
  if (port !== undefined && !(typeof port === 'number' && Number.isSafeInteger(port) && port > 0 && port < 65536)) {
    return `\`mcp.${name}.oauth.callbackPort\` is not a port. Give the port the OAuth app's callback is registered on, a whole number from 1 to 65535, like 8791.`;
  }
  return undefined;
};

/** Why `<at>.secretHeaders` does not name a secret for each of a server's headers, each named once whatever its case, or `undefined`. */
const secretHeadersRefuses = (at: string, given: unknown, headers: unknown) => {
  if (!isMap(given))
    return `\`${at}.secretHeaders\` is not a map of headers to secrets. Give an object of header names to secret names, like { "Authorization": "api-token" }.`;
  if (Object.hasOwn(given, '')) return `\`${at}.secretHeaders\` has a header with no name. Name it, or take it off.`;
  const unnamed = Object.keys(given).find((header) => typeof given[header] !== 'string' || !given[header]);
  if (unnamed !== undefined)
    return `\`${at}.secretHeaders.${unnamed}\` names no secret. Give the name the engine's \`secrets\` knows it by.`;
  const names = [...Object.keys(isMap(headers) ? headers : {}), ...Object.keys(given)].map((name) => name.toLowerCase());
  const twice = names.find((name, n) => names.indexOf(name) !== n);
  if (twice === undefined) return undefined;
  return `\`${at}\` gives the header \`${twice}\` twice, and a header's name has no case: one would hide the other. Keep it in \`secretHeaders\` if it is a secret, else in \`headers\`.`;
};

/** Why `mcp.<name>`, a server with a `url`, is not one a harness can reach — or `undefined`. */
const remoteRefuses = (name: string, server: Record<string, unknown>, at: string) => {
  if (typeof server.url !== 'string' || !server.url)
    return `\`mcp.${name}.url\` is not an address. Give it as a string, like "https://example.com/mcp".`;
  if (server.type !== 'http' && server.type !== 'sse') {
    return `${at} has a \`url\` and ${server.type === undefined ? 'no `type`' : `\`type: ${JSON.stringify(server.type)}\``}. Give "type": "http", or "sse": Claude Code loads no server from a url without one.`;
  }
  if (server.headers !== undefined && !isStringMap(server.headers))
    return `\`mcp.${name}.headers\` is not a map of strings. Quote every value, like { "Authorization": "Bearer ..." }.`;
  const secret = server.secretHeaders === undefined ? undefined : secretHeadersRefuses(`mcp.${name}`, server.secretHeaders, server.headers);
  return secret ?? (server.oauth === undefined ? undefined : oauthRefuses(name, server.oauth));
};

/**
 * Why a task's `mcp` is not a map of MCP servers, as a sentence that says what to write — or
 * `undefined`. Closed, like a brief's keys, because Claude Code does not refuse an entry it cannot
 * use: a `url` with no `type` loads no server and says nothing.
 * @param mcp The task's `config.mcp` as filed, of any shape.
 */
export const mcpRefuses = (mcp: unknown) => {
  const shape =
    'An entry is { "command": "npx", "args": [...], "env": {...} }, or { "type": "http", "url": "https://...", "headers": {...}, "oauth": { "clientId": "..." } }, as in a `.mcp.json`.';
  if (!isMap(mcp)) return `\`mcp: ${JSON.stringify(mcp)}\` is not a map of MCP servers by name. ${shape}`;
  for (const [name, server] of Object.entries(mcp)) {
    const at = `\`mcp.${name}\``;
    if (!/^[\w-]+$/.test(name)) return `\`mcp: ${JSON.stringify(name)}\` is not a server name. Use letters, digits, - and _.`;
    if (!isMap(server)) return `${at} is not a server. ${shape}`;
    const local = 'command' in server;
    if (local === 'url' in server) return `${at} has ${local ? 'both `command` and `url`' : 'neither `command` nor `url`'}. ${shape}`;
    if (local && 'oauth' in server) {
      return `${at} has a \`command\` and \`oauth\`, and a server the harness starts signs in to nothing. Take \`oauth\` off it, or give it a \`url\` instead of a \`command\`.`;
    }
    const stray = Object.keys(server).find(
      (k) => !(local ? ['type', 'command', 'args', 'env', 'secretEnv'] : ['type', 'url', 'headers', 'secretHeaders', 'oauth']).includes(k),
    );
    if (stray) return `${at} has \`${stray}\`, which a server with a \`${local ? 'command' : 'url'}\` does not take. ${shape}`;
    const why = local ? localRefuses(name, server) : remoteRefuses(name, server, at);
    if (why) return why;
  }
  return undefined;
};

/** The form of a server's bytes, which is the form of the server: a local one stays local, and a remote one remote. */
type BytesOf<S extends McpServer> = S extends LocalMcpServer ? LocalMcpServer : RemoteMcpServer;

/**
 * One recorded server as a harness is handed it: the same facts, rebuilt in one fixed key order — `type`, `url`, `headers` sorted by
 * name, `secretHeaders` the same, then `oauth` — and nothing else.
 *
 * **The one producer.** Claude Code files a sign-in under `name|sha256({type,url,headers})[:16]`, so the bytes of a server's wire
 * facts *are* its identity: a session handed a server spelled one way and a state read of it spelled another are two servers to
 * Claude Code, and the second finds no sign-in. Every road that hands a recorded server to a harness goes through here — the
 * session's `Options.mcpServers` and the state read both — so the config a page judged is the config the session runs. Sorting
 * the headers makes the record's own key order no part of that identity: a person who reorders two headers in a form keeps their
 * sign-in.
 *
 * `secretHeaders` names secrets and is no header yet: a key is computed of a server once its values are laid in (`withServerSecrets`,
 * `secret-env.ts`), which hands it through here again.
 *
 * `oauth` sits outside the hash, which is why it may be edited without asking for a new sign-in; a header may not (measured,
 * finding 6).
 *
 * A server the harness starts is rebuilt the same way, in the order `type`, `command`, `args`, `env`, `secretEnv`; it signs in to
 * nothing, so no
 * sign-in rests on its bytes. Pure.
 * @param server The recorded server, a remote one or one the harness starts.
 */
export const mcpServerOf = <S extends McpServer>(server: S) => ('command' in server ? localOf(server) : remoteOf(server)) as BytesOf<S>;

/**
 * Whether `server` is given its `Authorization` header, in plain text or by a secret: it is signed in to by that header, so no sign-in
 * and no token of one is for it.
 * @param server The remote server, as recorded or as handed.
 */
export const givesAuthorization = (server: RemoteMcpServer) =>
  [server.headers, server.secretHeaders].some((headers) =>
    Object.keys(headers ?? {}).some((name) => name.toLowerCase() === 'authorization'),
  );

/** A server the harness starts, in its one key order. */
const localOf = (server: LocalMcpServer) =>
  ({
    type: 'stdio',
    command: server.command,
    ...(server.args === undefined ? {} : { args: [...server.args] }),
    ...(server.env === undefined ? {} : { env: { ...server.env } }),
    ...(server.secretEnv === undefined ? {} : { secretEnv: { ...server.secretEnv } }),
  }) satisfies LocalMcpServer;

/** `headers` sorted by name, the one order a server's bytes list them in. */
const byName = (headers: Readonly<Record<string, string>>) =>
  Object.fromEntries(Object.entries(headers).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** A server the harness connects to, in its one key order. */
const remoteOf = (server: RemoteMcpServer) => ({
  type: server.type,
  url: server.url,
  ...(server.headers === undefined ? {} : { headers: byName(server.headers) }),
  ...(server.secretHeaders === undefined ? {} : { secretHeaders: byName(server.secretHeaders) }),
  ...(server.oauth === undefined
    ? {}
    : {
        oauth: {
          clientId: server.oauth.clientId,
          ...(server.oauth.callbackPort === undefined ? {} : { callbackPort: server.oauth.callbackPort }),
        },
      }),
});

/**
 * A session's servers, its task's `mcp`, written to `file` as an MCP config (`{"mcpServers": …}`) — or `file` cleared when
 * there is none, so a re-spawn never finds servers it was not given. Owner-only: an `env` or
 * `headers` value may be a secret. For a harness handed a config file of its own (`HarnessSpec`, a `.mcp.json`'s shape); a Claude
 * Code session, a job's and a held one's alike, hands the servers over as a value (`attachedOptions`), which the SDK
 * sends on its `initialize` request, in no file and on no command line. Returns
 * the file's absolute path: a `file` given relative is relative to the engine, not to the
 * session's cwd.
 * @param file The config file's path, relative to the engine's folder where not absolute.
 * @param mcp The session's servers by name; undefined or empty to clear the file.
 */
export const writeMcpConfig = (file: string, mcp: Record<string, unknown> | undefined) => {
  if (!mcp || !Object.keys(mcp).length) {
    fs.rmSync(file, { force: true });
    return undefined;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ mcpServers: mcp }), { mode: 0o600 });
  return path.resolve(file);
};

/**
 * The MCP server names a Codex config gives, as `codex mcp add` writes them: `[mcp_servers.<name>]`
 * tables and the tables under them. Not TOML in general — an inline `mcp_servers = {…}` is not read —
 * so a name it misses is left to Codex's own merge.
 * @param toml The text of the harness's config file.
 */
export const codexMcpServerNames = (toml: string) => {
  const names = new Set<string>();
  for (const raw of toml.split('\n')) {
    const [, quoted, bare] = /^\[mcp_servers\.(?:"((?:[^"\\]|\\.)*)"|([\w-]+))(?:\.[^\]]*)?\]$/.exec(raw.trim()) ?? [];
    const name = quoted ?? bare;
    if (name !== undefined) names.add(name);
  }
  return names;
};

/** A TOML basic string. JSON's escapes are TOML's; TOML also wants DEL escaped. */
const tomlString = (s: string) => JSON.stringify(s).replace(/\x7f/g, '\\u007f');
const tomlTable = (entries: ReadonlyArray<readonly [string, string | undefined]>) =>
  `{${entries.flatMap(([k, v]) => (v === undefined ? [] : [`${tomlString(k)}=${v}`])).join(',')}}`;
const tomlStrings = (m: Record<string, string> | undefined) =>
  m === undefined ? undefined : tomlTable(Object.entries(m).map(([k, v]) => [k, tomlString(v)] as const));

/**
 * A task's `mcp` as Codex's `mcp_servers` table, inline: `command`, `args`, `env`, or `url` with its
 * `type` as `transport` and its headers as `http_headers`. One value with every name quoted, because a dotted `-c` key is split on
 * every dot, quotes or none (Codex answers "invalid transport in `mcp_servers."a`").
 *
 * The transport is written because a url without one is the half-formed entry `mcpRefuses` exists to prevent: Codex names the
 * transport itself ("invalid transport"), so a remote server that does not say which is one that loads and says nothing.
 *
 * **No oauth table.** A remote server's `oauth` is dropped here, and a recorded server reaches a Codex session with no sign-in. Nothing of
 * Codex has been measured — not whether it reads such a table, not what it would call the fields, not where it would file a
 * credential — so writing one would be a guess spelled as configuration. A Codex task is shown its servers rather than refused
 * them, and the state a page reads of one is unread, never a false `connected`; Codex's sign-in is measured before it is built.
 * @param mcp The task's servers by name.
 */
export const codexMcpServers = (mcp: Record<string, McpServer>) =>
  tomlTable(
    Object.entries(mcp).map(
      ([name, s]) =>
        [
          name,
          'command' in s
            ? tomlTable([
                ['command', tomlString(s.command)],
                ['args', s.args && `[${s.args.map((a) => tomlString(a)).join(',')}]`],
                ['env', tomlStrings(s.env)],
              ])
            : tomlTable([
                ['url', tomlString(s.url)],
                ['transport', tomlString(s.type)],
                ['http_headers', tomlStrings(s.headers)],
              ]),
        ] as const,
    ),
  );
