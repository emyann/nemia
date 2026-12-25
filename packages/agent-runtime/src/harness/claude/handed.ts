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
 * Each copy is alone in a folder of its own, granted to read: a file the host renames into a granted folder is seen by a running session,
 * so a copy is removed and its folder never. A copy only follows Claude Code's file: what is due is refreshed by Claude Code itself, run
 * outside the wall on its own file, and copied again. Everything is worked out from what is on disk, so a restart loses nothing.
 *
 * Beside them, a walled session is told the config folder of its own it runs under (`SpawnRequest.sessionFolder`), in its run's own folder,
 * and the host's folder it is made ready from and taken back into (`taken.ts`): the task's harness folder, `<root>/claude-folder` where it
 * names none, given here the trust the engine's own file gives.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { HandedStepOf } from '../../../contracts/claude-handed.contract.ts';
import { replaceFile } from '../../core/replace.ts';
import { setsFolderVariable, type HarnessArgs } from '../args.ts';
import type { Backend } from '../backend.ts';
import { runPathOf } from '../detached/detached.ts';
import type { HandedToken } from '../mcp-handed.ts';
import { claudeExecutableOf, SIGN_IN_FOLDER } from '../mcp-sign-in.ts';
import { claudeMcpStatus } from '../mcp-state.ts';
import { REFRESH_MARGIN_MS, tokenFileOf } from '../mcp-token.ts';
import { everyMcpServer } from '../mcp.ts';
import type { RemoteMcpServer, SpawnRequest } from '../seam.ts';
import { ownFolderOf } from '../detached/own-folder.ts';
import { filesOf } from './attached-file.ts';
import { claudeCredentialsHome, forgetHeldNeedsAuth } from './folder.ts';
import { claudeQuota, TOKEN_VARIABLE } from './quota.ts';
import { claudeConfigFile, claudeSeeded, claudeTrustFollowed } from './trust.ts';
import { claudeKeepsFile, claudeStored, CREDENTIALS_FILE, mcpKeyOf, type StoredToken } from './store.ts';

/**
 * What the host does with the copy of a sign-in it hands to walled sessions (`contracts/claude-handed.contract.ts`).
 * @param kept The sign-in as Claude Code's own file holds it, null for none.
 * @param handed Whether a copy is there.
 * @param now The time, in milliseconds since the epoch.
 * @param marginMs How long before its expiry a sign-in is due a refresh.
 * @public
 */
export const handedStepOf: HandedStepOf = (kept, handed, now, marginMs) => {
  if (kept === null) return handed ? 'remove' : 'keep';
  if (kept.refreshable && kept.expiresAt !== null && now >= kept.expiresAt - marginMs) return 'refresh';
  return kept.agrees ? 'keep' : 'write';
};

/**
 * The folders under the engine's root: the login's copy, the servers' copies, the host's config folder for a walled task that names none,
 * and the one a refresh runs under outside the wall, which no session is granted, so none can plant what that Claude Code reads.
 */
const LOGIN_FOLDER = 'claude-login';
const TOKENS_FOLDER = 'claude-tokens';
const CONFIG_FOLDER = 'claude-folder';
const REFRESH_FOLDER = 'claude-refresh';

/** How long one refresh by Claude Code may take before it is given up on, in milliseconds. */
const RENEW_MS = 20_000;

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
  /** How long one refresh may take, in milliseconds, `RENEW_MS` where absent. */
  readonly renewMs?: number | undefined;
  /** How Claude Code is asked, `ASKS` where absent. */
  readonly asks?: ClaudeAsks | undefined;
  /** The machine's platform, this one's where absent. */
  readonly platform?: NodeJS.Platform | undefined;
};

/** The folder `folder` of `root`, made for its owner alone where it is not there. */
const folderMade = (...parts: readonly string[]) => {
  const folder = path.join(...parts);
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  return folder;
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

/**
 * One copy: its `file`, the sign-in it copies as `stored` holds it, and the text the copy says it in, which marks a refresh under way
 * until `refreshingUntil` where a reader waits on one.
 */
type Copy = {
  readonly file: string;
  readonly kept: (stored: Stored) => StoredToken | undefined;
  readonly text: (stored: Stored, refreshingUntil?: number) => string;
};

/** The login's copy: what Claude Code reads of a login, and no refresh token. None is kept where a token in the environment signs in. */
const loginCopy = (root: string) =>
  ({
    file: path.join(root, LOGIN_FOLDER, CREDENTIALS_FILE),
    kept: ({ login }) => (process.env[TOKEN_VARIABLE] ? undefined : login),
    text: ({ login }) =>
      JSON.stringify({ claudeAiOauth: { accessToken: login?.accessToken, expiresAt: login?.expiresAt ?? null, ...login?.plan } }),
  }) satisfies Copy as Copy;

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
  }) satisfies Copy as Copy;

/** The refreshes under way in this process, by the copy's file: each asked once, however many need it. */
const renewing = new Map<string, { readonly until: number; readonly done: Promise<void> }>();

/** The text of `file`, undefined where there is none. */
const textOf = (file: string) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
};

/** What `copy` needs, given what Claude Code's file holds. A mark of a refresh under way here is no difference. */
const stepOf = (copy: Copy, stored: Stored, now: number, refreshable: boolean) => {
  const kept = copy.kept(stored);
  const said = textOf(copy.file);
  const until = renewing.get(copy.file)?.until;
  const agrees = kept !== undefined && (said === copy.text(stored) || (until !== undefined && said === copy.text(stored, until)));
  const asked = kept === undefined ? null : { expiresAt: kept.expiresAt, refreshable: refreshable && kept.refreshable, agrees };
  return handedStepOf(asked, said !== undefined, Math.round(now), REFRESH_MARGIN_MS);
};

/** `copy` made to say what Claude Code's file holds, with no refresh asked; its folder is there already, and stays. */
const synced = (copy: Copy, stored: Stored) => {
  const need = stepOf(copy, stored, Date.now(), false);
  if (need === 'write') replaceFile(copy.file, copy.text(stored), { mode: 0o600 });
  if (need === 'remove') fs.rmSync(copy.file, { force: true });
};

/** The names in the folder `folder`, none where it is not there. */
const namesIn = (folder: string) => {
  try {
    return fs.readdirSync(folder);
  } catch {
    return [];
  }
};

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

/** `ask` waited for at most `ms`, then told to stop; how it ended is not told, since the file says it. */
const bounded = async (ask: (stop: AbortSignal) => Promise<unknown>, ms: number) => {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  await Promise.race([ask(stop.signal).catch(() => undefined), late]);
  clearTimeout(timer);
  stop.abort();
};

/**
 * `copy`'s sign-in refreshed by Claude Code through `ask`, then copied again as the file says, whether or not it could be. The copy is
 * marked meanwhile, since the provider may end the old token first. Two that need it wait on one ask.
 */
const renewed = (copy: Copy, ask: (stop: AbortSignal) => Promise<unknown>, ms: number) => {
  const running = renewing.get(copy.file);
  if (running !== undefined) return running.done;
  const until = Date.now() + ms;
  const run = async () => {
    try {
      const stored = claudeStored();
      if (copy.kept(stored) !== undefined) replaceFile(copy.file, copy.text(stored, until), { mode: 0o600 });
      await bounded(ask, ms);
    } finally {
      renewing.delete(copy.file);
      synced(copy, claudeStored());
    }
  };
  const done = Promise.resolve().then(run);
  renewing.set(copy.file, { until, done });
  return done;
};

/** One copy and how its sign-in is refreshed. */
type Handing = { readonly copy: Copy; readonly ask: (stop: AbortSignal) => Promise<unknown> };

/** `copy` brought up to date, its sign-in refreshed first where due. */
const settled = async (at: ClaudeHandedAt, { copy, ask }: Handing) => {
  const stored = claudeStored();
  if (stepOf(copy, stored, Date.now(), true) === 'refresh') return renewed(copy, ask, at.renewMs ?? RENEW_MS);
  synced(copy, stored);
};

const loginHanding = (at: ClaudeHandedAt) =>
  ({
    copy: loginCopy(at.root),
    ask: () => (at.asks ?? ASKS).login(at, at.renewMs ?? RENEW_MS),
  }) satisfies Handing;

/** A server as a session is handed it, where it is one Claude Code signs in to by itself: remote, and with no helper of its own. */
const signsInItself = (server: unknown): server is RemoteMcpServer =>
  typeof server === 'object' &&
  server !== null &&
  'url' in server &&
  typeof server.url === 'string' &&
  'type' in server &&
  typeof server.type === 'string' &&
  !('headersHelper' in server);

/** The servers a session is handed, none where its checkout's file cannot be read, which its spawn refuses in its own words. */
const serversOf = (cwd: string, config: HarnessArgs | undefined) => {
  try {
    return everyMcpServer(cwd, config);
  } catch {
    return {};
  }
};

/** Each server of a session that Claude Code signs in to by itself, by name, with its copy and its refresh. */
const serverHandings = (at: ClaudeHandedAt, cwd: string, config: HarnessArgs | undefined) =>
  Object.entries(serversOf(cwd, config)).flatMap(([name, server]) => {
    if (!signsInItself(server)) return [];
    const key = mcpKeyOf(name, server);
    const copy = serverCopy(at.root, key);
    return [{ name, server, key, copy, ask: (stop: AbortSignal) => (at.asks ?? ASKS).server(at, name, server, stop) }];
  });

/** The session's config folder, by its name in its run's own folder. */
const SESSION_FOLDER = 'claude';

/**
 * The host's config folder and the session's own a walled session is started on: neither where the task's `env` names one. The host's is
 * the task's, given the trust the engine's file gives; else the runtime's, whose trust is the engine's and no more, known by its path since
 * a kept request names it at a take-up. The session's is in its run's own folder: a held session's, which is long-lived, or a job's.
 */
const foldersFor = (root: string, { name, config, restartPolicy }: SpawnRequest) => {
  if (setsFolderVariable(config, 'CLAUDE_CONFIG_DIR')) return {};
  const ours = path.join(root, CONFIG_FOLDER);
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
  const servers = serverHandings(at, r.cwd, r.config).filter(
    ({ name, key }) => !Object.hasOwn(r.mcpTokenFiles ?? {}, name) && stored.server(key) !== undefined,
  );
  for (const { copy } of servers) folderMade(path.dirname(copy.file));
  const login = credentialsFolder === undefined ? [] : [loginHanding(at)];
  await Promise.all([...login, ...servers].map((handing) => settled(at, handing)));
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
 * @param tasks The working folder and configuration of each Claude Code task in flight.
 */
export const claudeSourcesOf = (
  at: ClaudeHandedAt,
  tasks: readonly { readonly cwd: string; readonly config: HarnessArgs | undefined }[],
) => {
  if (tasks.length === 0) return [];
  const stored = claudeStored();
  const servers = tasks.flatMap(({ cwd, config }) => serverHandings(at, cwd, config));
  const ours = servers.filter(({ name, server }) => !fs.existsSync(tokenFileOf(at.root, name, server)));
  return [loginHanding(at), ...ours]
    .filter(({ copy }) => fs.existsSync(path.dirname(copy.file)))
    .map((handing) => ({
      id: handing.copy.file,
      leftMs: (now: number) => leftMsOf(handing.copy, stored, now),
      renew: () => settled(at, handing),
    }));
};

/** How long until `copy` needs the host, none where it does now, null where it never will by the clock. */
const leftMsOf = (copy: Copy, stored: Stored, now: number) => {
  if (stepOf(copy, stored, now, true) !== 'keep') return 0;
  const kept = copy.kept(stored);
  if (kept === undefined || !kept.refreshable || kept.expiresAt === null) return null;
  return kept.expiresAt - REFRESH_MARGIN_MS - Math.round(now);
};

/**
 * A watch of Claude Code's credentials folder for the scope's life, which syncs the copies as the file is replaced (`claudeSynced`): the
 * person's own Claude Code may refresh a token and so end the one a session reads. The effect given back starts it, once, when a session
 * has been handed a copy. The tick is the backstop, so a watch that cannot be made is logged and left, and one that failed is started
 * again by the next.
 * @param root The engine's store root.
 */
export const claudeWatch = (root: string) =>
  Effect.map(
    Effect.acquireRelease(
      Effect.sync(() => ({ state: 'none' as 'none' | 'watching' | 'left', close: () => {} })),
      (watch) => Effect.sync(() => watch.close()),
    ),
    (watch) =>
      Effect.suspend(() => {
        const folder = claudeCredentialsHome();
        if (watch.state !== 'none' || !fs.existsSync(path.join(root, LOGIN_FOLDER)) || !fs.existsSync(folder)) return Effect.void;
        return Effect.try(() => {
          const watcher = fs.watch(folder, { persistent: false }, (_, file) => {
            if (file !== CREDENTIALS_FILE) return;
            try {
              claudeSynced(root);
            } catch {
              return;
            }
          });
          watcher.on('error', () => {
            watcher.close();
            watch.state = 'none';
          });
          watch.close = () => watcher.close();
          watch.state = 'watching';
        }).pipe(
          Effect.catch((e) => {
            watch.state = 'left';
            return Effect.logWarning(`${folder} is not watched, so a sign-in changed there reaches walled sessions at the next tick`, e);
          }),
        );
      }),
  );
