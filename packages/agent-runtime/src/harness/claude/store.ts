/**
 * Claude Code's own credentials file, as the runtime reads it: the account's login and every browser sign-in of an MCP server, in one
 * `.credentials.json` that Claude Code replaces by rename (`docs/harness.md`, *Claude Code's credentials file*). The runtime only reads
 * it, and takes of a refresh token nothing but whether there is one: Claude Code stays its only holder.
 *
 * On macOS Claude Code keeps these in the Keychain and writes no such file, so where there is none there is nothing to keep from a
 * session here (`claudeKeepsFile`).
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import { own } from '../../core/own.ts';
import { claudeCredentialsHome } from './folder.ts';

/** The file's name, in the credentials folder and in a copy of the login. */
export const CREDENTIALS_FILE = '.credentials.json';

/** The file Claude Code keeps every sign-in in, read at call time. */
const claudeCredentialsFile = () => path.join(claudeCredentialsHome(), CREDENTIALS_FILE);

/**
 * Whether Claude Code keeps its sign-ins in a file on this machine: everywhere but on macOS, where it does only once the file is there.
 * @param platform The machine's platform, this one's unless a test gives another.
 */
export const claudeKeepsFile = (platform: NodeJS.Platform = process.platform) =>
  platform !== 'darwin' || fs.existsSync(claudeCredentialsFile());

const RefreshToken = Schema.optionalKey(Schema.NullOr(Schema.String));
const Expiry = Schema.optionalKey(Schema.NullOr(Schema.Number));
const Word = Schema.optionalKey(Schema.NullOr(Schema.String));

const Store = Schema.Struct({
  claudeAiOauth: Schema.optionalKey(Schema.Unknown),
  mcpOAuth: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});
const readStore = Schema.decodeUnknownOption(Schema.fromJsonString(Store));

const Login = Schema.Struct({
  accessToken: Schema.String,
  refreshToken: RefreshToken,
  expiresAt: Expiry,
  scopes: Schema.optionalKey(Schema.Array(Schema.String)),
  subscriptionType: Word,
  rateLimitTier: Word,
});
const readLogin = Schema.decodeUnknownOption(Login);

const Server = Schema.Struct({ accessToken: Schema.String, refreshToken: RefreshToken, expiresAt: Expiry });
const readServer = Schema.decodeUnknownOption(Server);

/** A sign-in's token as the file holds it, with whether a refresh token is held beside it, and never that token. */
export type StoredToken = { readonly accessToken: string; readonly expiresAt: number | null; readonly refreshable: boolean };

/** The account's login as the file holds it: its token, and what Claude Code reads beside it of the plan. */
export type StoredLogin = StoredToken & {
  readonly plan: { readonly scopes?: readonly string[]; readonly subscriptionType?: string | null; readonly rateLimitTier?: string | null };
};

/** What `read` says of a token, none where it did not decode or is empty, as an entry of a server only discovered is. */
const tokenOf = (read: Option.Option<typeof Server.Type>) => {
  if (Option.isNone(read) || read.value.accessToken === '') return undefined;
  const { accessToken, refreshToken, expiresAt } = read.value;
  return {
    accessToken,
    expiresAt: expiresAt === undefined || expiresAt === null ? null : Math.max(0, Math.round(expiresAt)),
    refreshable: typeof refreshToken === 'string' && refreshToken !== '',
  } satisfies StoredToken;
};

/** The login of `value`, undefined for none. */
const loginOf = (value: unknown) => {
  const read = readLogin(value);
  const token = tokenOf(read);
  if (token === undefined || Option.isNone(read)) return undefined;
  const { accessToken: _, refreshToken: __, expiresAt: ___, ...plan } = read.value;
  return { ...token, plan } satisfies StoredLogin;
};

/** The file's text, undefined where it cannot be read. */
const storeText = () => {
  try {
    return fs.readFileSync(claudeCredentialsFile(), 'utf8');
  } catch {
    return undefined;
  }
};

/** What Claude Code's credentials file holds now: `login`, the account's, and `server`, a server's sign-in by its key (`mcpKeyOf`). */
export const claudeStored = () => {
  const text = storeText();
  const { claudeAiOauth, mcpOAuth = {} } = (text === undefined ? undefined : Option.getOrUndefined(readStore(text))) ?? {};
  return { login: loginOf(claudeAiOauth), server: (key: string) => tokenOf(readServer(own(mcpOAuth, key))) };
};

/** A remote server as a session is handed it, of which Claude Code reads its key. */
export type KeyedServer = { readonly type: string; readonly url: string; readonly headers?: Readonly<Record<string, string>> | undefined };

/**
 * The key Claude Code files a server's browser sign-in under: its name and the first 16 hex digits of the sha256 of its wire bytes, an
 * empty `headers` where it has none.
 * @param name The name the session is handed the server under.
 * @param server The server exactly as the session is handed it, its headers in that order.
 */
export const mcpKeyOf = (name: string, server: KeyedServer) => {
  const { type, url, headers = {} } = server;
  return `${name}|${createHash('sha256').update(JSON.stringify({ type, url, headers })).digest('hex').slice(0, 16)}`;
};
