/**
 * What a walled Claude Code session is handed of the sign-ins Claude Code keeps (`store.ts`). They lie in one file, refresh tokens
 * included, which no walled session is granted, so the host copies out what one session may read:
 *
 * - the account's login without its refresh token, `<root>/claude-login/.credentials.json`, which the session finds by
 *   `CLAUDE_SECURESTORAGE_CONFIG_DIR` (`SpawnRequest.credentialsFolder`);
 * - the access token of each server its task names and a person signed in to by the browser,
 *   `<root>/claude-tokens/<name>-<hash>/token.json`, in the shape the helper of a sign-in by a code reads
 *   (`mcp-handed.ts`, `SpawnRequest.mcpTokenFiles`).
 *
 * What a copy needs, its refresh and the watch of Claude Code's file are `harness/handed.ts`'s: what is due is refreshed by Claude Code
 * itself, run outside the wall on its own file, and copied again.
 *
 * Beside them, a walled session is told the config folder of its own it runs under (`SpawnRequest.sessionFolder`), in its run's own folder,
 * and the host's folder it is made ready from and taken back into (`taken.ts`): the task's harness folder, `<root>/claude-folder` where it
 * names none, given here the trust the engine's own file gives.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { namesIn } from '../../core/own-bytes.ts';
import { setsFolderVariable, type HarnessArgs } from '../args.ts';
import type { Backend } from '../backend.ts';
import { runPathOf } from '../detached/detached.ts';
import { folderMade, leftMsOf, RENEW_MS, settled, signInWatch, synced, type Copy, type Handing } from '../handed.ts';
import type { HandedToken } from '../mcp-handed.ts';
import { claudeExecutableOf, SIGN_IN_FOLDER } from '../mcp-sign-in.ts';
import { claudeMcpStatus } from '../mcp-state.ts';
import { givesAuthorization } from '../mcp.ts';
import { tokenFileOf } from '../mcp-token.ts';
import { serversGiven } from '../secret-env.ts';
import type { RemoteMcpServer, SpawnRequest } from '../seam.ts';
import { ownFolderOf } from '../detached/own-folder.ts';
import { filesOf } from './attached-file.ts';
import { claudeCredentialsHome, forgetHeldNeedsAuth } from './folder.ts';
import { claudeQuota, TOKEN_VARIABLE } from './quota.ts';
import { claudeConfigFile, claudeSeeded, claudeTrustFollowed } from './trust.ts';
import { claudeKeepsFile, claudeStored, CREDENTIALS_FILE, mcpKeyOf } from './store.ts';

/**
 * The folders under the engine's root: the login's copy, the servers' copies, the host's config folder for a walled task that names none,
 * and the one a refresh runs under outside the wall, which no session is granted, so none can plant what that Claude Code reads.
 */
const LOGIN_FOLDER = 'claude-login';
const TOKENS_FOLDER = 'claude-tokens';
const REFRESH_FOLDER = 'claude-refresh';

/** How Claude Code is asked for a refresh, each a parameter a test gives; the real ones are `ASKS`. */
export type ClaudeAsks = {
  /** Connects to one server on Claude Code's own file, which refreshes its token where due. Ended by `stop`. */
  readonly server: (at: ClaudeHandedAt, name: string, server: RemoteMcpServer, stop: AbortSignal) => Promise<unknown>;
  /** Asks the plan's usage on Claude Code's own file, which refreshes the login where due. */
  readonly login: (at: ClaudeHandedAt, withinMs: number) => Promise<unknown>;
};

/** Where the copies are made and which Claude Code refreshes what they are copied from. */
export type ClaudeHandedAt = {
  /** The engine's store root, which the copies' folders lie under. */
  readonly root: string;
  /** The Claude Code the engine names (`EngineOptions.claudeExecutable`), as its sessions run it. */
  readonly executable?: string | undefined;
  /** The folder a Claude Code is looked for in where none is named. */
  readonly harnessBin?: string | undefined;
  /** The names of the engine's environment let through to the Claude Code that refreshes a server's token, as to its sessions. */
  readonly inherits?: readonly string[] | undefined;
  /** How long one refresh may take, in milliseconds, `RENEW_MS` where absent. */
  readonly renewMs?: number | undefined;
  /** How Claude Code is asked, `ASKS` where absent. */
  readonly asks?: ClaudeAsks | undefined;
  /** The machine's platform, this one's where absent. */
  readonly platform?: NodeJS.Platform | undefined;
};

/** Claude Code asked as the engine's sessions run it, outside any wall. */
const ASKS: ClaudeAsks = {
  server: (at, name, server, stop) => {
    const folder = folderMade(at.root, REFRESH_FOLDER);
    forgetHeldNeedsAuth(folder, [name]);
    return claudeMcpStatus(
      { [name]: server },
      folderMade(at.root, SIGN_IN_FOLDER),
      claudeExecutableOf(at.executable, at.harnessBin),
      stop,
      folder,
      at.inherits,
    );
  },
  login: (at, withinMs) =>
    Effect.runPromise(
      claudeQuota({
        timeoutMs: withinMs,
        ...(at.executable === undefined ? {} : { command: at.executable }),
        ...(at.harnessBin === undefined ? {} : { harnessBin: at.harnessBin }),
      }),
    ),
};

type Stored = ReturnType<typeof claudeStored>;

/** The login's copy: what Claude Code reads of a login, and no refresh token. None is kept where a token in the environment signs in. */
const loginCopy = (root: string) =>
  ({
    file: path.join(root, LOGIN_FOLDER, CREDENTIALS_FILE),
    kept: ({ login }) => (process.env[TOKEN_VARIABLE] ? undefined : login),
    text: ({ login }) =>
      JSON.stringify({ claudeAiOauth: { accessToken: login?.accessToken, expiresAt: login?.expiresAt ?? null, ...login?.plan } }),
  }) satisfies Copy<Stored> as Copy<Stored>;

/** The folder a server's copy is alone in, named so that its name gives the key back (`keyOfFolder`). */
const folderOfKey = (key: string) => {
  const at = key.lastIndexOf('|');
  return `${encodeURIComponent(key.slice(0, at))}-${key.slice(at + 1)}`;
};

/** The key a server's folder was named by, undefined for a folder this module did not name. */
const keyOfFolder = (folder: string) => {
  const [, name, hash] = /^(.*)-([0-9a-f]{16})$/.exec(folder) ?? [];
  if (name === undefined || hash === undefined) return undefined;
  try {
    return `${decodeURIComponent(name)}|${hash}`;
  } catch {
    return undefined;
  }
};

/** The copy of the sign-in Claude Code files under `key`: the access token and its expiry. */
const serverCopy = (root: string, key: string) =>
  ({
    file: path.join(root, TOKENS_FOLDER, folderOfKey(key), 'token.json'),
    kept: (stored) => stored.server(key),
    text: (stored, refreshingUntil) => {
      const kept = stored.server(key);
      return JSON.stringify({
        accessToken: kept?.accessToken ?? '',
        expiresAt: kept?.expiresAt ?? null,
        ...(refreshingUntil === undefined ? {} : { refreshingUntil }),
      } satisfies HandedToken);
    },
  }) satisfies Copy<Stored> as Copy<Stored>;

/**
 * Every copy a session was ever handed made to say what Claude Code's file holds now, with no refresh asked: what a new sign-in, a sign-out
 * or a refresh made by the person's own Claude Code asks for.
 * @param root The engine's store root.
 */
export const claudeSynced = (root: string) => {
  const stored = claudeStored();
  if (fs.existsSync(path.join(root, LOGIN_FOLDER))) synced(loginCopy(root), stored);
  for (const folder of namesIn(path.join(root, TOKENS_FOLDER))) {
    const key = keyOfFolder(folder);
    if (key !== undefined) synced(serverCopy(root, key), stored);
  }
};

const loginHanding = (at: ClaudeHandedAt) =>
  ({
    copy: loginCopy(at.root),
    stored: claudeStored,
    withinMs: at.renewMs,
    ask: () => (at.asks ?? ASKS).login(at, at.renewMs ?? RENEW_MS),
  }) satisfies Handing<Stored>;

/**
 * A server as a session is handed it, where it is one Claude Code signs in to by itself: remote, and with no helper and no `Authorization`
 * header of its own.
 */
const signsInItself = (server: unknown): server is RemoteMcpServer =>
  typeof server === 'object' &&
  server !== null &&
  'url' in server &&
  typeof server.url === 'string' &&
  'type' in server &&
  typeof server.type === 'string' &&
  !('headersHelper' in server) &&
  !givesAuthorization(server as RemoteMcpServer);

/** Each server of `mcp`, its secrets given, that Claude Code signs in to by itself, by name, with its copy and its refresh. */
const serverHandings = (at: ClaudeHandedAt, mcp: HarnessArgs['mcp']) =>
  Object.entries(mcp ?? {}).flatMap(([name, server]) => {
    if (!signsInItself(server)) return [];
    const key = mcpKeyOf(name, server);
    const copy = serverCopy(at.root, key);
    const ask = (stop: AbortSignal) => (at.asks ?? ASKS).server(at, name, server, stop);
    return [{ name, server, key, copy, stored: claudeStored, withinMs: at.renewMs, ask }];
  });

/** The session's config folder, by its name in its run's own folder. */
const SESSION_FOLDER = 'claude';

/**
 * The config folder the runtime makes of its own, which a walled session whose task was handed none is started on.
 * @param root The runtime's store root.
 */
export const claudeRuntimeFolder = (root: string) => path.join(root, 'claude-folder');

/**
 * The host's config folder and the session's own a walled session is started on: neither where the task's `env` names one. The host's is
 * the task's, given the trust the engine's file gives; else the runtime's, whose trust is the engine's and no more, known by its path since
 * a kept request names it at a take-up. The session's is in its run's own folder: a held session's, which is long-lived, or a job's.
 */
const foldersFor = (root: string, { name, config, restartPolicy }: SpawnRequest) => {
  if (setsFolderVariable(config, 'CLAUDE_CONFIG_DIR')) return {};
  const ours = claudeRuntimeFolder(root);
  const harnessFolder = config?.harnessFolder ?? ours;
  if (harnessFolder === ours) claudeTrustFollowed(claudeConfigFile(folderMade(ours)));
  else claudeSeeded(claudeConfigFile(harnessFolder));
  const own = restartPolicy === 'Always' ? filesOf(root, name).own : ownFolderOf(runPathOf({ name: 'claude' }, root, name));
  return { config: { ...config, harnessFolder }, sessionFolder: path.join(own, SESSION_FOLDER) };
};

/** Whether the task's own `env` says where its sessions sign in from, so that no login is handed to them. */
const signsInElsewhere = (config: HarnessArgs | undefined) =>
  setsFolderVariable(config, 'CLAUDE_CONFIG_DIR') || setsFolderVariable(config, 'CLAUDE_SECURESTORAGE_CONFIG_DIR');

/**
 * `r` as a walled session is started on it: the config folder of its own, the host's it is made ready from, the folder its login is read
 * from, and the token file of each of its servers a person signed in to by the browser, what is due refreshed first. A token the runtime
 * holds itself (`tokened`) wins, and so does a folder the task's `env` names. Where Claude Code keeps no file (macOS), its two folders
 * alone. Its filed `config` is not changed. Rejects where a copy cannot be written, which starts nothing.
 * @param at Where the copies are made and how Claude Code is asked.
 * @param r What a harness is asked to start.
 */
export const withClaudeHanded = async (at: ClaudeHandedAt, r: SpawnRequest) => {
  const folders = foldersFor(at.root, r);
  if (!claudeKeepsFile(at.platform)) return { ...r, ...folders } satisfies SpawnRequest;
  const stored = claudeStored();
  const credentialsFolder = signsInElsewhere(r.config) ? undefined : folderMade(at.root, LOGIN_FOLDER);
  const servers = serverHandings(at, serversGiven(r)).filter(
    ({ name, key }) => !Object.hasOwn(r.mcpTokenFiles ?? {}, name) && stored.server(key) !== undefined,
  );
  for (const { copy } of servers) folderMade(path.dirname(copy.file));
  const login = credentialsFolder === undefined ? [] : [loginHanding(at)];
  await Promise.all([...login, ...servers].map((handing) => settled(handing)));
  const files = servers.flatMap(({ name, copy }) => (fs.existsSync(copy.file) ? [[name, copy.file] as const] : []));
  return {
    ...r,
    ...folders,
    ...(credentialsFolder === undefined ? {} : { credentialsFolder }),
    ...(files.length === 0 ? {} : { mcpTokenFiles: { ...r.mcpTokenFiles, ...Object.fromEntries(files) } }),
  } satisfies SpawnRequest;
};

/**
 * What each Claude Code spawn passes through, a take-up included: `withClaudeHanded` where the backend walls the session now, and
 * otherwise the request as it is, less the two folders a request kept in a run file names from when it was written, which are worked out
 * again. An unwalled session reads Claude Code's own file.
 * @param backend Where the session runs, asked at each spawn; absent, the host's, which has no wall.
 * @param at Where the copies are made and how Claude Code is asked.
 */
export const claudeHandedOn = (backend: Backend | undefined, at: ClaudeHandedAt) => (r: SpawnRequest) => {
  const { credentialsFolder: _, sessionFolder: __, ...rest } = r;
  return backend?.declared.walls === true ? withClaudeHanded(at, rest) : Promise.resolve<SpawnRequest>(rest);
};

/**
 * What the tick keeps fresh for the Claude Code tasks in flight: the login's copy and each of their servers', where a walled session was
 * handed one (its folder is there). Each says when it next needs the host, null for never, and how it is brought up to date.
 * @param at Where the copies are made and how Claude Code is asked.
 * @param tasks The working folder and configuration of each Claude Code task in flight, its servers' secrets given (`serversNow`).
 */
export const claudeSourcesOf = (
  at: ClaudeHandedAt,
  tasks: readonly { readonly cwd: string; readonly config: HarnessArgs | undefined }[],
) => {
  if (tasks.length === 0) return [];
  const stored = claudeStored();
  const servers = tasks.flatMap(({ config }) => serverHandings(at, config?.mcp));
  const ours = servers.filter(({ name, server }) => !fs.existsSync(tokenFileOf(at.root, name, server)));
  return [loginHanding(at), ...ours]
    .filter(({ copy }) => fs.existsSync(path.dirname(copy.file)))
    .map((handing) => ({
      id: handing.copy.file,
      leftMs: (now: number) => leftMsOf(handing.copy, stored, now),
      renew: () => settled(handing),
    }));
};

/**
 * A watch of Claude Code's credentials file for the scope's life, which syncs the copies as the file is replaced (`claudeSynced`,
 * `signInWatch`).
 * @param root The engine's store root.
 */
export const claudeWatch = (root: string) =>
  signInWatch({
    folder: claudeCredentialsHome,
    file: CREDENTIALS_FILE,
    handedIn: path.join(root, LOGIN_FOLDER),
    sync: () => claudeSynced(root),
  });
