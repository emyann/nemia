/**
 * A factory's MCP servers, as its record holds them: the shape of one, remote or local, the refusals that keep a secret out of the store
 * and a bare command out of a factory (`../local-servers/local.ts`), and the split that gives a factory's server precedence over the
 * checkout's `.mcp.json`.
 *
 * One entry per server, fenced per agent: a read-only or toolset variant of a server is a different wire identity and so a different
 * sign-in, so a factory keeps one entry and an agent's `allowedTools:`/`disallowedTools:` over `mcp__<server>__<tool>` names the tools
 * it may call. Pure; the file is `servers.store.ts`'s and the verbs `servers.verb.ts`'s.
 */
import { SERVER_NAME } from '../../keys/index.ts';
import { HEADER_MASK, LOCAL_TRANSPORT, type McpServerWrite, type McpTransport } from 'objects';
import type { HeaderWrittenOf } from '../../../contracts/header-mask.contract.ts';
import { isLocalWritten, LOCAL_REFUSED, localServerRefusal, localServerSeen, type LocalServer } from '../local-servers/local.ts';

/** The header a factory refuses to record by name: a person types no secret, and a server signs in instead. */
const REFUSED_HEADER = 'authorization';

/**
 * One remote server a factory records: its wire facts — `type`, `url`, `headers` — and the facts of the OAuth client it signs in through,
 * never a secret. The wire facts are the server's identity to the harness, which files a sign-in under
 * `name|sha256({type,url,headers})[:16]`: changing any of them asks for a new sign-in, and `oauth`, which sits outside that hash, does
 * not.
 */
export type RemoteServer = {
  readonly type: McpTransport;
  readonly url: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly oauth?: { readonly clientId: string; readonly callbackPort?: number };
};

/** One server a factory records: a remote one, or a local one, which Nemia installs on this machine (`LocalServer`). */
export type FactoryServer = RemoteServer | LocalServer;

/** One builtin server of Nemia, as the board offers it for an add: its name, and the facts a factory would record of it. */
export type BuiltinServer = FactoryServer & { readonly name: string };

/**
 * Whether a recorded server is a local one, which no state read starts and no sign-in reaches.
 * @param server The server as its record holds it.
 */
export const isLocalServer = (server: FactoryServer): server is LocalServer => server.type === LOCAL_TRANSPORT;

/** The record's servers by name. */
export type FactoryServers = Readonly<Record<string, FactoryServer>>;

/** The program of an installed local server as a session starts it, its arguments and environment as recorded. */
export type StartedServer = {
  readonly type?: typeof LOCAL_TRANSPORT;
  readonly command: string;
  readonly args?: string[];
  readonly env?: Record<string, string>;
};

/** A recorded server as a filing is handed it: the server a harness takes, and the folder a local one's package is kept in. */
export type HandedServer = { readonly server: RemoteServer | StartedServer; readonly folder?: string };

/**
 * Why `name` is no name for a factory's server, or `undefined`: the same name a `.mcp.json` keys one by (`SERVER_NAME`), since an
 * agent's `mcp:` line resolves a name against the record and the checkout's file alike, and one a session's tool names are built from
 * (`mcp__<name>__<tool>`).
 * @param name The server's name as given.
 */
export const serverNameRefusal = (name: string) => {
  if (!name) return "A server is named, and this name is empty. Give the name an agent's `mcp:` line will ask for.";
  if (SERVER_NAME.test(name)) return undefined;
  return `\`${name}\` is not a server's name: letters, digits, - and _ — github or local_docs, say.`;
};

/**
 * Why `server` cannot be recorded for a factory, as a sentence that says what to do, or `undefined`:
 *
 * - a local server that is no package at an exact version (`localServerRefusal`): a bare command names a program one machine has and
 *   another has not, and a range or a tag names a different one each day;
 * - an `Authorization` header, refused **by name**: it is the one header that is a credential, the record is a plain file read by
 *   anything that reads the store, and a server's own sign-in is the road for one. Every other header is free — the hosted GitHub
 *   server's toolsets are headers — and a header changed after a sign-in makes a new sign-in key, which the form says beside the
 *   field;
 * - a `url` that is no address, and a transport the harness does not load from one.
 *
 * The runtime refuses the rest of a server's shape where it is handed one (`mcpRefuses`): this is what a *factory's* record refuses
 * beyond that.
 * @param server The server as given, of any shape, read from a file or a request.
 */
export const factoryServerRefusal = (server: unknown) => {
  if (typeof server !== 'object' || server === null || Array.isArray(server)) {
    return `A server is { "type": "http", "url": "https://…" }, with optional \`headers\` and \`oauth\`, or { "type": "stdio", "package": { "registryType": "npm", "identifier": "…", "version": "1.2.3" } }; this is ${JSON.stringify(server)}.`;
  }
  const s = server as Record<string, unknown>;
  if (isLocalWritten(s)) {
    const refused = localServerRefusal(localServerSeen(s));
    return refused === null ? undefined : LOCAL_REFUSED[refused];
  }
  if (typeof s.url !== 'string' || !/^https?:\/\/\S+$/.test(s.url)) {
    return `A server's \`url\` is the address it is reached at, like https://api.githubcopilot.com/mcp/; this is ${JSON.stringify(s.url)}.`;
  }
  if (s.type !== 'http' && s.type !== 'sse') {
    return `A server's transport is "http" or "sse", and the harness loads no server from a url without one; this is ${JSON.stringify(s.type)}. Give "type": "http".`;
  }
  const headers = s.headers;
  if (headers !== undefined) {
    if (
      typeof headers !== 'object' ||
      headers === null ||
      Array.isArray(headers) ||
      Object.values(headers).some((v) => typeof v !== 'string')
    ) {
      return `A server's \`headers\` are strings by name, like { "X-MCP-Toolsets": "actions,repos" }; this is ${JSON.stringify(headers)}.`;
    }
    const credential = Object.keys(headers).find((h) => h.toLowerCase() === REFUSED_HEADER);
    if (credential) {
      return `\`${credential}\` is a credential, and a factory's record is a plain file: nothing a person types enters it. A factory's server signs in instead — the sign-in keeps the token in the runtime's own store, never in the record — so take the header off and sign the server in. Every other header is kept, the toolset headers included.`;
    }
  }
  return undefined;
};

/** Whether `n` is a port an OAuth app's callback can be registered on: a whole number from 1 to 65535. */
const isPort = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= 65535;

/** Why a server's headers or its callback port are none, or undefined: a header with no name, a port that is none. */
const partsRefusal = (server: Pick<McpServerWrite, 'headers' | 'oauth'>) => {
  if (server.headers !== undefined && Object.hasOwn(server.headers, ''))
    return 'A header is sent by its name, and one has none: give each header its name, as { "X-MCP-Toolsets": "actions,repos" }.';
  const port = server.oauth?.callbackPort;
  return port === undefined || isPort(port)
    ? undefined
    : `--callback-port (\`oauth.callbackPort\`) takes the port the OAuth app's callback is registered on, a whole number from 1 to 65535, and \`${port}\` is not one: --callback-port 8791.`;
};

/**
 * A server's own facts and no other key, each header's value as the mask where `masked`: what a record keeps and what a read serves.
 * @param server The server, as its record holds it or as a write that was not refused sends it.
 * @param masked Whether each header's value is given as the mask.
 */
export const serverFacts = (server: FactoryServer, masked: boolean) => {
  if (isLocalServer(server)) {
    const { registryType, identifier, version } = server.package;
    return {
      type: server.type,
      package: { registryType, identifier, version },
      ...(server.command === undefined ? {} : { command: server.command }),
      ...(server.args === undefined ? {} : { args: [...server.args] }),
      ...(server.env === undefined ? {} : { env: { ...server.env } }),
    };
  }
  return {
    type: server.type,
    url: server.url,
    ...(server.headers === undefined ? {} : { headers: masked ? maskedHeaders(server.headers) : { ...server.headers } }),
    ...(server.oauth === undefined ? {} : { oauth: { ...server.oauth } }),
  };
};

/**
 * A server's write as the record would hold it, its headers as sent, or why it is refused: the one road of every write, a factory's, the
 * library's and a proposal's. With no `type`, a server written as a local one with no `url` is `stdio`, and any other `http`.
 * @param write The server as the write sends it, of any shape.
 */
export const serverRead = (write: unknown) => {
  const sent: unknown =
    typeof write === 'object' && write !== null && !Array.isArray(write) && !('type' in write && write.type !== undefined)
      ? { ...write, type: isLocalWritten({ ...write }) && !('url' in write && write.url !== undefined) ? LOCAL_TRANSPORT : 'http' }
      : write;
  const refused = factoryServerRefusal(sent) ?? partsRefusal(sent as McpServerWrite);
  return refused === undefined ? { server: serverFacts(sent as FactoryServer, false) satisfies FactoryServer } : { refused };
};

/**
 * Why a whole record cannot be written, or `undefined`: the first name or server it refuses, in the record's order.
 * @param servers The record's servers by name, each of any shape.
 */
export const factoryServersRefusal = (servers: Readonly<Record<string, unknown>>) => {
  for (const [name, server] of Object.entries(servers)) {
    const bad = serverNameRefusal(name) ?? factoryServerRefusal(server);
    if (bad) return name ? `\`${name}\`: ${bad}` : bad;
  }
  return undefined;
};

/**
 * An agent's `mcp:` names split against the factory's record: those the **factory** supplies, as servers to hand the session, and
 * those left to the checkout's `.mcp.json`, as names.
 *
 * The factory comes first: a name it records is taken out of `projectMcp` altogether, which both gives the factory precedence and
 * keeps the runtime's existing "one would hide the other" refusal (`projectMcpRefusalOf`) untripped — a name on both lists would
 * otherwise refuse the step rather than resolve. A name the factory does not record resolves against the checkout exactly as it did,
 * and is still refused there when the file does not declare it.
 *
 * It hands a server on as it is given; the one producer of the bytes a harness sees (`mcpServerOf`) is applied once, by the
 * one reader of the record (`recordedServers`, `tick/told.verb.ts`), so a session is handed the same spelling a state read was: the
 * harness files a sign-in under those bytes, and two spellings are two servers to it. Pure.
 * @param named The servers the agent's `mcp:` line names, or undefined where it names none.
 * @param record The factory's servers by name, or undefined where it records none.
 */
export const splitServers = <S>(named: readonly string[] | undefined, record: Readonly<Record<string, S>> | undefined) => {
  if (!named?.length) return { checkout: [] };
  const mine = named.flatMap((name) => {
    if (record === undefined || !Object.hasOwn(record, name)) return [] satisfies Array<[string, S]>;
    const server = record[name];
    return (server === undefined ? [] : [[name, server]]) satisfies Array<[string, S]>;
  });
  const checkout = named.filter((name) => !mine.some(([own]) => own === name));
  return { ...(mine.length ? { mcp: Object.fromEntries(mine) } : {}), checkout };
};

/**
 * A header as a write keeps it, against `stored`, the value the record holds for it, null for none: `sent` where it is a value of its
 * own; the stored value where it is `HEADER_MASK`, which a read served for it; refused where it is the mask and nothing is stored, a mask
 * that stands for no value.
 * @param sent The header's value as the write sends it, perhaps `HEADER_MASK`.
 * @param stored The value the record holds for the header, or null where it holds none.
 */
export const headerWritten: HeaderWrittenOf = (sent, stored) => {
  if (sent !== HEADER_MASK) return { value: sent };
  return stored === null ? { refused: 'masked' } : { value: stored };
};

/**
 * `headers` as a read serves them: each value as `HEADER_MASK`, so no read carries a header's value out of the store.
 * @param headers A server's headers by name, as the record holds them.
 */
export const maskedHeaders = (headers: Readonly<Record<string, string>>) =>
  Object.fromEntries(Object.keys(headers).map((name) => [name, HEADER_MASK]));
