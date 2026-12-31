/**
 * A factory's MCP servers, as its record holds them: the shape of one, remote or local, the refusals that keep a secret out of the store
 * and a bare command out of a factory (`../local-servers/local.ts`), and
 * why a header is not kept (`headerRefusal`). A step's sessions are handed these and the library's it added, and no other.
 *
 * One entry per server, fenced per agent: a read-only or toolset variant of a server is a different wire identity and so a different
 * sign-in, so a factory keeps one entry and an agent's `allowedTools:`/`disallowedTools:` over `mcp__<server>__<tool>` names the tools
 * it may call. Pure; the file is `servers.store.ts`'s and the verbs `servers.verb.ts`'s.
 */
import { SERVER_NAME } from '../../keys/index.ts';
import { LOCAL_TRANSPORT, type EnvValue, type McpServerWrite, type McpTransport } from 'objects';
import type { HeaderRefusal, HeaderRefusalOf, HeaderSeen } from '../../../contracts/server-header.contract.ts';
import { FORMER_HEADER_MASK, secretEnvOf, secretRefOf, secretsNamed } from '../../secret/index.ts';
import { isLocalWritten, LOCAL_REFUSED, localServerRefusal, localServerSeen, type LocalServer } from '../local-servers/local.ts';

/** The header that carries a credential by its name: given from a Secret, never in plain text. */
const CREDENTIAL_HEADER = 'authorization';

/** A header's name as HTTP takes one: a name of anything else is never sent, and could read as other words at a gate. */
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/**
 * One remote server a factory records: its wire facts — `type`, `url`, `headers` — and the facts of the OAuth client it signs in through,
 * never a secret: a header is plain text, served as written, or names a key of a Secret whose value is the header whole. The wire facts,
 * the values given, are the server's identity to the harness, which files a sign-in under
 * `name|sha256({type,url,headers})[:16]`: changing any of them asks for a new sign-in, and `oauth`, which sits outside that hash, does
 * not.
 */
export type RemoteServer = {
  readonly type: McpTransport;
  readonly url: string;
  readonly headers?: Readonly<Record<string, EnvValue>>;
  readonly oauth?: { readonly clientId: string; readonly callbackPort?: number };
};

/**
 * A remote server as the runtime is handed it: its plain headers, and each given from a Secret with the name the engine asks its value
 * by.
 */
type ReachedServer = Omit<RemoteServer, 'headers'> & {
  readonly headers?: Record<string, string>;
  readonly secretHeaders?: Record<string, string>;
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

/** The program of an installed local server as a session starts it, its arguments and plain environment as recorded. */
type StartedServer = {
  readonly type?: typeof LOCAL_TRANSPORT;
  readonly command: string;
  readonly args?: string[];
  readonly env?: Record<string, string>;
  /** Each variable given from a Secret, with the name the engine asks its value by. */
  readonly secretEnv?: Record<string, string>;
};

/** A recorded server as a filing is handed it: the server a harness takes, and the folder a local one's package is kept in. */
export type HandedServer = { readonly server: ReachedServer | StartedServer; readonly folder?: string };

/**
 * Each key of a Secret a recorded server names, with the variable or the header it is given as.
 * @param server The server as its record holds it.
 */
export const serverSecrets = (server: FactoryServer) => secretsNamed(isLocalServer(server) ? server.env : server.headers);

/**
 * A recorded remote server as the runtime is handed it: each header that names a key of a Secret by the engine's name of it, never a value.
 * @param factory The factory whose Secrets are named, `default` among them.
 * @param server The remote server as its record holds it.
 */
export const reachedServer = (factory: string, server: RemoteServer) => {
  const { headers, ...rest } = server;
  const named = secretEnvOf(factory, headers);
  const secret = Object.keys(named.secretEnv).length > 0;
  return {
    ...rest,
    ...(headers !== undefined && (!secret || Object.keys(named.env).length > 0) && { headers: named.env }),
    ...(secret && { secretHeaders: named.secretEnv }),
  } satisfies ReachedServer;
};

/**
 * Why a header is not kept, the first that holds, or null (`server-header.contract.ts`).
 * @param seen The header as a write sends it (`headerSeen`).
 * @public its contract is proved by its name.
 */
export const headerRefusal: HeaderRefusalOf = (seen) => {
  if (seen.name === '') return 'Unnamed';
  if (seen.given.kind === 'Reference') return null;
  if (seen.given.kind === 'Neither') return 'Neither';
  if (seen.given.text === seen.formerMask) return 'FormerMask';
  return seen.credential ? 'PlainCredential' : null;
};

/** The header `name` given `value`, of any shape, as `headerRefusal` judges it. */
const headerSeen = (name: string, value: unknown) =>
  ({
    name,
    credential: name.toLowerCase() === CREDENTIAL_HEADER,
    given: typeof value === 'string' ? { kind: 'Text', text: value } : { kind: secretRefOf(value) === undefined ? 'Neither' : 'Reference' },
    formerMask: FORMER_HEADER_MASK,
  }) satisfies HeaderSeen;

/** A header that names a key of a Secret, as a definition writes it. */
const REFERENCE = '{ "valueFrom": { "secretKeyRef": { "name": "github", "key": "authorization" } } }';

/** What to do for each reason a header is not kept: the header by its name, and never what it was given. */
const HEADER_REFUSED: Readonly<Record<HeaderRefusal, (name: string) => string>> = {
  Unnamed: () => 'A header is sent by its name, and one has none: give each header its name, as { "X-MCP-Toolsets": "actions,repos" }.',
  Neither: (name) =>
    `The header ${name} is a string, like "actions,repos", or a key of a Secret, ${REFERENCE}: what it was given is neither. Give it one of the two.`,
  FormerMask: (name) =>
    `The header ${name} is given ${FORMER_HEADER_MASK}, which a release before this one served in a header's place and which stands for no value now. Give the header its value in plain text, or name the key of a Secret that holds it, ${REFERENCE}.`,
  PlainCredential: (name) =>
    `The header ${name} is a credential, and a record is served as it was written. Put the whole header in a key of a Secret, nemia factory secret set <factory> github authorization, the value on stdin, and name it: ${REFERENCE}. Or take the header off and sign the server in.`,
};

/** The first header of `headers` no record keeps, with what to do, or undefined. */
const headerRefused = (headers: unknown) => {
  if (typeof headers !== 'object' || headers === null) return undefined;
  for (const [name, value] of Object.entries(headers)) {
    const why = headerRefusal(headerSeen(name, value));
    if (why !== null) return { name, words: HEADER_REFUSED[why](name) };
  }
  return undefined;
};

/**
 * Why `name` is no name for a factory's server, or `undefined`: the name an agent's `mcp:` line asks for
 * and a session's tool names are built from (`SERVER_NAME`, `mcp__<name>__<tool>`).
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
 * - a header no record keeps (`headerRefusal`): an `Authorization` in plain text among them, since a record is served as written, where a
 *   key of a Secret or the server's own sign-in is the road for one. Every other header is free — the hosted GitHub server's toolsets are
 *   headers — and a header changed after a sign-in makes a new sign-in key, which the form says beside the field;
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
    if (typeof headers !== 'object' || headers === null || Array.isArray(headers))
      return `A server's \`headers\` are a map by name, like { "X-MCP-Toolsets": "actions,repos" }. Give one entry a header.`;
  }
  return headerRefused(headers)?.words;
};

/** Whether `n` is a port an OAuth app's callback can be registered on: a whole number from 1 to 65535. */
const isPort = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= 65535;

/**
 * Why a server's headers or its callback port are none, or undefined: a name HTTP does not take or one given twice, a port that is none.
 */
const partsRefusal = (server: Pick<McpServerWrite, 'headers' | 'oauth'>) => {
  const names = Object.keys(server.headers ?? {});
  if (!names.every((name) => HEADER_NAME.test(name)))
    return "A header's name is letters, digits and -, with no space, and one is not: give it as the server's documentation spells it, like X-MCP-Toolsets.";
  const twice = names.find((name, n) => names.findIndex((other) => other.toLowerCase() === name.toLowerCase()) !== n);
  if (twice !== undefined)
    return `The header ${twice} is given twice, and a header's name has no case: one would hide the other. Keep one of them.`;
  const port = server.oauth?.callbackPort;
  return port === undefined || isPort(port)
    ? undefined
    : `--callback-port (\`oauth.callbackPort\`) takes the port the OAuth app's callback is registered on, a whole number from 1 to 65535, and \`${port}\` is not one: --callback-port 8791.`;
};

/**
 * `headers` as a record keeps them: each plain text as written, and each key of a Secret in one spelling, whatever order it was written in.
 * @param headers A remote server's headers by name.
 */
export const headersFacts = (headers: NonNullable<RemoteServer['headers']>) =>
  Object.fromEntries(
    Object.entries(headers).map(([name, value]) => {
      const ref = secretRefOf(value);
      return [name, ref === undefined ? value : { valueFrom: { secretKeyRef: { name: ref.name, key: ref.key } } }];
    }),
  );

/**
 * A server's own facts and no other key: what a record keeps and what a read serves, which hold no value of a Secret.
 * @param server The server, as its record holds it or as a write that was not refused sends it.
 */
export const serverFacts = (server: FactoryServer) => {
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
    ...(server.headers === undefined ? {} : { headers: headersFacts(server.headers) }),
    ...(server.oauth === undefined ? {} : { oauth: { ...server.oauth } }),
  };
};

/**
 * A server's write as the record would hold it, its headers as sent, or why it is refused: the one road of every write, a factory's, the
 * library's and a proposal's; `field` is the header's, where one is refused. With no `type`, a server written as a local one with no
 * `url` is `stdio`, and any other `http`.
 * @param write The server as the write sends it, of any shape.
 */
export const serverRead = (write: unknown) => {
  const sent: unknown =
    typeof write === 'object' && write !== null && !Array.isArray(write) && !('type' in write && write.type !== undefined)
      ? { ...write, type: isLocalWritten({ ...write }) && !('url' in write && write.url !== undefined) ? LOCAL_TRANSPORT : 'http' }
      : write;
  const refused = factoryServerRefusal(sent) ?? partsRefusal(sent as McpServerWrite);
  if (refused === undefined) return { server: serverFacts(sent as FactoryServer) satisfies FactoryServer };
  const header = headerRefused((sent as { readonly headers?: unknown }).headers);
  return { refused, field: header?.words === refused ? `spec.headers.${header.name}` : undefined };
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
